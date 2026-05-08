import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import { db } from '../firebase';

// ---- Types ----

interface HistoricalOrder {
    totalPrice: number;
    totalCost: number;
    timestamp: { seconds: number; nanoseconds: number } | null;
    items: Array<{
        flavorId: string;
        name: string;
        price: number;
        quantity: number;
    }>;
}

interface WeatherDay {
    date: string;
    tempMax: number;
    precipitation: number;
    weatherCode: number;
}

export interface DayForecast {
    date: string;
    dayOfWeek: string;
    dayIndex: number;
    baselineRevenue: number;
    weatherMultiplier: number;
    weatherReason: string;
    weatherIcon: string;
    predictedRevenue: number;
    predictedOrders: number;
    tempMax: number;
    precipitation: number;
}

export interface FlavorCombo {
    flavor1Id: string;
    flavor1Name: string;
    flavor2Id: string;
    flavor2Name: string;
    avgRevenue: number;
    avgOrders: number;
    daysActive: number;
    score: number;
}

export interface DayRotation {
    date: string;
    dayOfWeek: string;
    recommended: FlavorCombo;
    alternates: FlavorCombo[];
    reason: string;
}

export interface StaffingRecommendation {
    date: string;
    dayOfWeek: string;
    predictedOrders: number;
    recommendedStaff: number;
    peakHours: Array<{ hour: number; expectedOrders: number }>;
    note: string;
}

export interface FlavorInventoryForecast {
    flavorId: string;
    flavorName: string;
    currentStock: number;
    dailyDemand: number;
    daysUntilStockout: number;
    suggestedReorderDate: string;
    urgency: 'critical' | 'warning' | 'ok';
}

export interface WeeklySummary {
    totalPredictedRevenue: number;
    totalPredictedOrders: number;
    bestDay: { date: string; dayOfWeek: string; revenue: number };
    worstDay: { date: string; dayOfWeek: string; revenue: number };
    avgDailyRevenue: number;
}

export interface PredictionResult {
    generatedAt: Date;
    forecast: DayForecast[];
    rotation: DayRotation[];
    staffing: StaffingRecommendation[];
    inventory: FlavorInventoryForecast[];
    summary: WeeklySummary;
    warnings: string[];
}

// ---- Constants ----

const KINSHASA_LAT = -4.4419;
const KINSHASA_LNG = 15.2663;
const HISTORY_DAYS = 30;
const ORDERS_PER_STAFF_PER_HOUR = 8;
const OPEN_HOURS = 10;
const MAX_STAFF = 4;
const REORDER_LEAD_DAYS = 2;

const FRENCH_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const FRENCH_DAYS_SHORT = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

// ---- Weather Multiplier (tuned for Kinshasa tropical climate) ----
// Kinshasa has frequent afternoon thunderstorms (Oct-May rainy season).
// Brief storms (low precipitation) don't kill sales — only sustained heavy rain does.
// Prioritize precipitation amount over weather codes.

function getWeatherMultiplier(temp: number, rain: number, _code: number): { multiplier: number; reason: string; icon: string } {
    // Heavy rain: sustained downpour significantly reduces foot traffic
    if (rain > 10) {
        return { multiplier: 0.5, reason: 'Fortes pluies (>10mm)', icon: '🌧️' };
    }
    // Moderate rain: noticeable impact but not a washout
    if (rain > 5) {
        return { multiplier: 0.7, reason: 'Pluies moderees', icon: '🌦️' };
    }
    // Light rain + hot: typical Kinshasa afternoon — brief storm, still hot, people buy ice cream
    if (rain > 2 && temp > 30) {
        return { multiplier: 1.0, reason: 'Averses passageres + chaleur', icon: '⛈️' };
    }
    // Light rain, cooler: mild impact
    if (rain > 2) {
        return { multiplier: 0.85, reason: 'Averses legeres', icon: '🌦️' };
    }
    // No significant rain — heat drives sales
    if (temp > 32) {
        return { multiplier: 1.5, reason: 'Chaleur intense (>32°C)', icon: '🔥' };
    }
    if (temp >= 25) {
        return { multiplier: 1.2, reason: 'Temps chaud', icon: '☀️' };
    }
    return { multiplier: 1.0, reason: 'Conditions normales', icon: '☁️' };
}

// ---- Data Fetchers ----

async function fetchHistoricalOrders(): Promise<HistoricalOrder[]> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - HISTORY_DAYS);

    const q = query(
        collection(db, 'orders'),
        where('timestamp', '>=', cutoff),
        orderBy('timestamp', 'desc')
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as HistoricalOrder);
}

async function fetchWeatherForecast(): Promise<WeatherDay[]> {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${KINSHASA_LAT}&longitude=${KINSHASA_LNG}&daily=weathercode,temperature_2m_max,precipitation_sum&timezone=Africa/Kinshasa&forecast_days=7`;
    const res = await fetch(url);
    const data = await res.json();
    const daily = data.daily;

    const days: WeatherDay[] = [];
    for (let i = 0; i < 7; i++) {
        days.push({
            date: daily.time[i],
            tempMax: daily.temperature_2m_max[i],
            precipitation: daily.precipitation_sum[i],
            weatherCode: daily.weathercode[i],
        });
    }
    return days;
}

async function fetchFlavorData(): Promise<Array<{ id: string; name: string; price: number; cost: number; stock: number }>> {
    const snap = await getDocs(collection(db, 'flavors'));
    return snap.docs.map(d => {
        const data = d.data();
        return { id: d.id, name: data.name, price: data.price || 0, cost: data.cost || 0, stock: data.stock || 0 };
    });
}

async function fetchInventoryStock(): Promise<Record<string, { name: string; total: number }>> {
    const snap = await getDocs(collection(db, 'inventory_batches'));
    const stockMap: Record<string, { name: string; total: number }> = {};
    snap.docs.forEach(d => {
        const data = d.data();
        const key = data.flavorId || data.flavorName;
        if (!stockMap[key]) stockMap[key] = { name: data.flavorName || key, total: 0 };
        stockMap[key].total += data.qty || 0;
    });
    return stockMap;
}

// ---- Algorithm 1: Revenue Forecast ----

function computeRevenueForecast(orders: HistoricalOrder[], weather: WeatherDay[]): DayForecast[] {
    // Group by day-of-week
    const dayRevenue: Record<number, number[]> = {};
    const dayOrders: Record<number, number[]> = {};
    const dailyBuckets: Record<string, { revenue: number; orders: number }> = {};

    for (const order of orders) {
        if (!order.timestamp) continue;
        const date = new Date(order.timestamp.seconds * 1000);
        const dayKey = date.toISOString().split('T')[0];
        if (!dailyBuckets[dayKey]) dailyBuckets[dayKey] = { revenue: 0, orders: 0 };
        dailyBuckets[dayKey].revenue += order.totalPrice || 0;
        dailyBuckets[dayKey].orders += 1;
    }

    // Aggregate by day-of-week
    for (const [dayKey, bucket] of Object.entries(dailyBuckets)) {
        const dow = new Date(dayKey + 'T12:00:00').getDay();
        if (!dayRevenue[dow]) dayRevenue[dow] = [];
        if (!dayOrders[dow]) dayOrders[dow] = [];
        dayRevenue[dow].push(bucket.revenue);
        dayOrders[dow].push(bucket.orders);
    }

    // Compute averages per day-of-week
    const avgRevenue: Record<number, number> = {};
    const avgOrders: Record<number, number> = {};
    for (let d = 0; d < 7; d++) {
        const revs = dayRevenue[d] || [];
        const ords = dayOrders[d] || [];
        avgRevenue[d] = revs.length > 0 ? Math.round(revs.reduce((a, b) => a + b, 0) / revs.length) : 0;
        avgOrders[d] = ords.length > 0 ? Math.round(ords.reduce((a, b) => a + b, 0) / ords.length) : 0;
    }

    // Global fallback if sparse data
    const allRevs = Object.values(dayRevenue).flat();
    const allOrds = Object.values(dayOrders).flat();
    const globalAvgRevenue = allRevs.length > 0 ? Math.round(allRevs.reduce((a, b) => a + b, 0) / allRevs.length) : 0;
    const globalAvgOrders = allOrds.length > 0 ? Math.round(allOrds.reduce((a, b) => a + b, 0) / allOrds.length) : 0;

    return weather.map(w => {
        const date = new Date(w.date + 'T12:00:00');
        const dow = date.getDay();
        const baseRevenue = avgRevenue[dow] || globalAvgRevenue;
        const baseOrders = avgOrders[dow] || globalAvgOrders;
        const { multiplier, reason, icon } = getWeatherMultiplier(w.tempMax, w.precipitation, w.weatherCode);

        return {
            date: w.date,
            dayOfWeek: FRENCH_DAYS[dow],
            dayIndex: dow,
            baselineRevenue: baseRevenue,
            weatherMultiplier: multiplier,
            weatherReason: reason,
            weatherIcon: icon,
            predictedRevenue: Math.round(baseRevenue * multiplier),
            predictedOrders: Math.round(baseOrders * multiplier),
            tempMax: w.tempMax,
            precipitation: w.precipitation,
        };
    });
}

// ---- Algorithm 2: Flavor Rotation ----

function computeFlavorRotation(
    orders: HistoricalOrder[],
    flavors: Array<{ id: string; name: string; price: number; cost: number }>,
    forecast: DayForecast[]
): DayRotation[] {
    // Build daily flavor combos from order history
    const dailyFlavors: Record<string, Set<string>> = {};
    const dailyRevenue: Record<string, number> = {};
    const dailyOrderCount: Record<string, number> = {};

    for (const order of orders) {
        if (!order.timestamp) continue;
        const date = new Date(order.timestamp.seconds * 1000);
        const dayKey = date.toISOString().split('T')[0];
        if (!dailyFlavors[dayKey]) dailyFlavors[dayKey] = new Set();
        if (!dailyRevenue[dayKey]) dailyRevenue[dayKey] = 0;
        if (!dailyOrderCount[dayKey]) dailyOrderCount[dayKey] = 0;

        dailyRevenue[dayKey] += order.totalPrice || 0;
        dailyOrderCount[dayKey] += 1;

        for (const item of order.items || []) {
            dailyFlavors[dayKey].add(item.flavorId);
        }
    }

    // Build combo performance map
    const comboStats: Record<string, { ids: [string, string]; revenue: number; orders: number; days: number }> = {};
    const flavorNames: Record<string, string> = {};
    for (const f of flavors) {
        flavorNames[f.id] = f.name;
    }

    for (const [dayKey, flavorSet] of Object.entries(dailyFlavors)) {
        const flavorIds = Array.from(flavorSet).sort();
        // Take top 2 flavors by occurrence as the "combo" for that day
        if (flavorIds.length < 2) continue;

        // Use the first 2 sorted flavor IDs as combo key
        const comboKey = flavorIds.slice(0, 2).join('|');
        if (!comboStats[comboKey]) {
            comboStats[comboKey] = {
                ids: [flavorIds[0], flavorIds[1]],
                revenue: 0, orders: 0, days: 0
            };
        }
        comboStats[comboKey].revenue += dailyRevenue[dayKey] || 0;
        comboStats[comboKey].orders += dailyOrderCount[dayKey] || 0;
        comboStats[comboKey].days += 1;
    }

    // Score combos
    const scoredCombos: FlavorCombo[] = Object.values(comboStats).map(c => {
        const avgRev = c.days > 0 ? Math.round(c.revenue / c.days) : 0;
        const avgOrd = c.days > 0 ? Math.round(c.orders / c.days) : 0;
        const reliability = Math.min(1, c.days / 5);
        return {
            flavor1Id: c.ids[0],
            flavor1Name: flavorNames[c.ids[0]] || c.ids[0],
            flavor2Id: c.ids[1],
            flavor2Name: flavorNames[c.ids[1]] || c.ids[1],
            avgRevenue: avgRev,
            avgOrders: avgOrd,
            daysActive: c.days,
            score: Math.round(avgRev * reliability),
        };
    }).sort((a, b) => b.score - a.score);

    // Fallback: if no combos, generate from top-margin flavors
    if (scoredCombos.length === 0) {
        const sorted = [...flavors].sort((a, b) => (b.price - b.cost) - (a.price - a.cost));
        if (sorted.length >= 2) {
            scoredCombos.push({
                flavor1Id: sorted[0].id,
                flavor1Name: sorted[0].name,
                flavor2Id: sorted[1].id,
                flavor2Name: sorted[1].name,
                avgRevenue: 0,
                avgOrders: 0,
                daysActive: 0,
                score: 0,
            });
        }
    }

    // Assign combos to 7 days with variety constraint
    const rotation: DayRotation[] = [];
    let lastComboKey = '';

    for (const day of forecast) {
        let chosen = scoredCombos[0];
        const currentKey = `${chosen.flavor1Id}|${chosen.flavor2Id}`;

        // Variety: don't repeat consecutive days
        if (currentKey === lastComboKey && scoredCombos.length > 1) {
            chosen = scoredCombos[1];
        }

        const chosenKey = `${chosen.flavor1Id}|${chosen.flavor2Id}`;
        const alternates = scoredCombos.filter(c =>
            `${c.flavor1Id}|${c.flavor2Id}` !== chosenKey
        ).slice(0, 2);

        let reason = `Meilleur revenu historique: ${(chosen.avgRevenue / 100).toFixed(2)}$/jour`;
        if (chosen.daysActive === 0) {
            reason = 'Recommandation basee sur les marges (pas de donnees historiques)';
        } else if (chosen.daysActive < 3) {
            reason = `Donnees limitees (${chosen.daysActive} jours) — a confirmer`;
        }

        rotation.push({
            date: day.date,
            dayOfWeek: day.dayOfWeek,
            recommended: chosen,
            alternates,
            reason,
        });

        lastComboKey = chosenKey;
    }

    return rotation;
}

// ---- Algorithm 3: Staffing ----

function computeStaffingRecommendations(orders: HistoricalOrder[], forecast: DayForecast[]): StaffingRecommendation[] {
    // Build hourly histogram by day-of-week
    const hourlyByDow: Record<number, number[]> = {};
    const weekCounts: Record<number, number> = {};

    for (const order of orders) {
        if (!order.timestamp) continue;
        const date = new Date(order.timestamp.seconds * 1000);
        const dow = date.getDay();
        const hour = date.getHours();
        if (!hourlyByDow[dow]) {
            hourlyByDow[dow] = new Array(24).fill(0);
            weekCounts[dow] = 0;
        }
        hourlyByDow[dow][hour]++;
    }

    // Count distinct weeks per DOW
    const dayDates: Record<number, Set<string>> = {};
    for (const order of orders) {
        if (!order.timestamp) continue;
        const date = new Date(order.timestamp.seconds * 1000);
        const dow = date.getDay();
        const dayKey = date.toISOString().split('T')[0];
        if (!dayDates[dow]) dayDates[dow] = new Set();
        dayDates[dow].add(dayKey);
    }
    for (const dow of Object.keys(dayDates)) {
        weekCounts[Number(dow)] = dayDates[Number(dow)].size;
    }

    return forecast.map(day => {
        const dow = day.dayIndex;
        const hourly = hourlyByDow[dow] || new Array(24).fill(0);
        const weeks = weekCounts[dow] || 1;

        // Average hourly orders
        const avgHourly = hourly.map(h => h / weeks);
        const globalAvg = avgHourly.reduce((a, b) => a + b, 0) / OPEN_HOURS;

        // Peak hours: hours with > 1.3x average and at least 1 order
        const peakThreshold = globalAvg * 1.3;
        const peakHours = avgHourly
            .map((orders, hour) => ({ hour, expectedOrders: Math.round(orders * day.weatherMultiplier * 10) / 10 }))
            .filter(h => h.expectedOrders > peakThreshold && h.expectedOrders > 0.5)
            .sort((a, b) => b.expectedOrders - a.expectedOrders)
            .slice(0, 4);

        // Staff calculation
        const recommended = Math.min(MAX_STAFF, Math.max(1,
            Math.ceil(day.predictedOrders / (ORDERS_PER_STAFF_PER_HOUR * OPEN_HOURS))
        ));

        // French note
        let note: string;
        if (day.predictedOrders <= 5) {
            note = 'Journee calme, 1 employe suffit.';
        } else if (peakHours.length > 0) {
            const peakStr = peakHours.map(p => `${p.hour}h`).join(', ');
            note = `Affluence prevue vers ${peakStr}. Prevoir ${recommended} employe${recommended > 1 ? 's' : ''}.`;
        } else {
            note = `Journee normale. ${recommended} employe${recommended > 1 ? 's' : ''} recommande${recommended > 1 ? 's' : ''}.`;
        }

        return {
            date: day.date,
            dayOfWeek: day.dayOfWeek,
            predictedOrders: day.predictedOrders,
            recommendedStaff: recommended,
            peakHours,
            note,
        };
    });
}

// ---- Algorithm 4: Inventory Forecast ----

function computeInventoryForecast(
    orders: HistoricalOrder[],
    flavors: Array<{ id: string; name: string }>,
    batchStock: Record<string, { name: string; total: number }>,
    forecast: DayForecast[]
): FlavorInventoryForecast[] {
    // Compute per-flavor daily demand from last 14 days
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
    const fourteenDayTs = fourteenDaysAgo.getTime() / 1000;

    const flavorSales: Record<string, number> = {};
    let daysInWindow = 0;
    const datesInWindow = new Set<string>();

    for (const order of orders) {
        if (!order.timestamp) continue;
        if (order.timestamp.seconds < fourteenDayTs) continue;
        const dayKey = new Date(order.timestamp.seconds * 1000).toISOString().split('T')[0];
        datesInWindow.add(dayKey);
        for (const item of order.items || []) {
            flavorSales[item.flavorId] = (flavorSales[item.flavorId] || 0) + (item.quantity || 1);
        }
    }
    daysInWindow = Math.max(1, datesInWindow.size);

    // Avg weather multiplier for next 7 days
    const avgMultiplier = forecast.length > 0
        ? forecast.reduce((s, f) => s + f.weatherMultiplier, 0) / forecast.length
        : 1.0;

    const today = new Date();

    return flavors.map(f => {
        const stock = batchStock[f.id]?.total || 0;
        const rawDailyDemand = (flavorSales[f.id] || 0) / daysInWindow;
        const adjustedDemand = rawDailyDemand * avgMultiplier;
        const daysUntil = adjustedDemand > 0 ? stock / adjustedDemand : 999;

        const reorderDate = new Date(today);
        reorderDate.setDate(reorderDate.getDate() + Math.max(0, Math.floor(daysUntil) - REORDER_LEAD_DAYS));

        let urgency: 'critical' | 'warning' | 'ok' = 'ok';
        if (daysUntil < 2) urgency = 'critical';
        else if (daysUntil < 5) urgency = 'warning';

        return {
            flavorId: f.id,
            flavorName: f.name,
            currentStock: stock,
            dailyDemand: Math.round(adjustedDemand * 10) / 10,
            daysUntilStockout: Math.round(daysUntil * 10) / 10,
            suggestedReorderDate: reorderDate.toISOString().split('T')[0],
            urgency,
        };
    });
}

// ---- Algorithm 5: Weekly Summary ----

function computeWeeklySummary(forecast: DayForecast[]): WeeklySummary {
    const totalRev = forecast.reduce((s, f) => s + f.predictedRevenue, 0);
    const totalOrd = forecast.reduce((s, f) => s + f.predictedOrders, 0);

    const best = forecast.reduce((a, b) => a.predictedRevenue >= b.predictedRevenue ? a : b, forecast[0]);
    const worst = forecast.reduce((a, b) => a.predictedRevenue <= b.predictedRevenue ? a : b, forecast[0]);

    return {
        totalPredictedRevenue: totalRev,
        totalPredictedOrders: totalOrd,
        bestDay: { date: best.date, dayOfWeek: best.dayOfWeek, revenue: best.predictedRevenue },
        worstDay: { date: worst.date, dayOfWeek: worst.dayOfWeek, revenue: worst.predictedRevenue },
        avgDailyRevenue: Math.round(totalRev / 7),
    };
}

// Exported for testing
export { getWeatherMultiplier, computeRevenueForecast, computeFlavorRotation, computeStaffingRecommendations, computeInventoryForecast, computeWeeklySummary };

// ---- Main Entry Point ----

export const PredictionService = {
    FRENCH_DAYS_SHORT,

    async generatePredictions(): Promise<PredictionResult> {
        const warnings: string[] = [];

        // Fetch all data in parallel
        const [orders, flavors, batchStock] = await Promise.all([
            fetchHistoricalOrders(),
            fetchFlavorData(),
            fetchInventoryStock(),
        ]);

        // Weather with fallback
        let weather: WeatherDay[];
        try {
            weather = await fetchWeatherForecast();
        } catch {
            warnings.push('Meteo indisponible — previsions basees uniquement sur l\'historique.');
            // Generate 7 days with neutral weather
            weather = [];
            for (let i = 0; i < 7; i++) {
                const d = new Date();
                d.setDate(d.getDate() + i);
                weather.push({ date: d.toISOString().split('T')[0], tempMax: 28, precipitation: 0, weatherCode: 3 });
            }
        }

        if (orders.length < 10) {
            warnings.push('Donnees insuffisantes — les previsions s\'amelioreront avec plus d\'historique.');
        }

        const forecast = computeRevenueForecast(orders, weather);
        const rotation = computeFlavorRotation(orders, flavors, forecast);
        const staffing = computeStaffingRecommendations(orders, forecast);
        const inventory = computeInventoryForecast(orders, flavors, batchStock, forecast);
        const summary = computeWeeklySummary(forecast);

        return { generatedAt: new Date(), forecast, rotation, staffing, inventory, summary, warnings };
    },
};
