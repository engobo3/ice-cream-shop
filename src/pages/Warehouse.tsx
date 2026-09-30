import React, { useState, useEffect } from 'react';
import QRCode from 'react-qr-code';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { useAuth } from '../context/AuthContext';
import { InventoryService } from '../services/InventoryService';
import { FlavorService } from '../services/FlavorService';
import type { Flavor } from '../models/Schemas';

const Warehouse: React.FC = () => {
    const { currentUser } = useAuth();
    const [activeTab, setActiveTab] = useState<'stow' | 'pick' | 'audit' | 'generate'>('stow');
    const [scanResult, setScanResult] = useState<string | null>(null);

    // Stow State
    const [stowBin, setStowBin] = useState('');
    const [stowItem, setStowItem] = useState(''); // flavorId
    const [stowItemName, setStowItemName] = useState('');
    const [stowQty, setStowQty] = useState('');
    const [flavors, setFlavors] = useState<Flavor[]>([]);

    useEffect(() => {
        const fetchFlavors = async () => {
            try {
                // Using Service for consistency
                // Note: we might need to import FlavorService if not already
                const data = await FlavorService.getAll();
                setFlavors(data);
            } catch (error) {
                console.error("Error fetching flavors:", error);
            }
        };
        fetchFlavors();
    }, []);

    // Pick State
    const [pickQuery, setPickQuery] = useState('');
    const [pickResults, setPickResults] = useState<any[]>([]);

    // Audit State
    const [auditBin, setAuditBin] = useState('');
    const [auditBatches, setAuditBatches] = useState<any[]>([]);
    const [auditAdjustments, setAuditAdjustments] = useState<Record<string, number>>({});

    // Generate State
    const [genPrefix, setGenPrefix] = useState('A');
    const [genStart, setGenStart] = useState(1);
    const [genCount, setGenCount] = useState(10);
    const [labels, setLabels] = useState<string[]>([]);

    const fetchBinContents = async (bin: string) => {
        const batches = await InventoryService.getBinContents(bin);
        setAuditBatches(batches);
        const initialAdjustments: Record<string, number> = {};
        batches.forEach((b: any) => initialAdjustments[b.id] = b.qty);
        setAuditAdjustments(initialAdjustments);
    };

    const onScanSuccess = (decodedText: string) => {
        setScanResult(decodedText);
        if (activeTab === 'stow') setStowBin(decodedText);
        if (activeTab === 'audit') {
            setAuditBin(decodedText);
            void fetchBinContents(decodedText);
        }
    };

    // Scanner
    useEffect(() => {
        if (activeTab === 'stow' || activeTab === 'audit') {
            const scanner = new Html5QrcodeScanner(
                "reader",
                { fps: 10, qrbox: { width: 250, height: 250 } },
                false
            );
            scanner.render(onScanSuccess, () => { });
            return () => { scanner.clear().catch(console.error); };
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- onScanSuccess reads activeTab, which is already the dependency
    }, [activeTab]);

    const handleStow = async () => {
        if (!stowBin || !stowItem || !stowQty) return;

        const result = await InventoryService.stowItem({
            flavorId: stowItem,
            flavorName: stowItemName,
            bin: stowBin,
            qty: parseInt(stowQty),
            userId: currentUser?.uid || 'warehouse_staff'
        });

        if (result.success) {
            alert(`${stowQty} ${stowItemName} réceptionné(s) dans ${stowBin}`);
            setStowItem('');
            setStowQty('');
        } else {
            alert('Erreur de réception: ' + result.error);
        }
    };

    const handleSearch = async () => {
        const results = await InventoryService.findItems(pickQuery);
        setPickResults(results);
    };

    const handleAuditConfirm = async () => {
        // Prepare adjustments list
        const adjustments = auditBatches.map(batch => ({
            batchId: batch.id,
            actualQty: auditAdjustments[batch.id],
            expectedQty: batch.qty,
            flavorName: batch.flavorName || 'Unknown' // Should exist
        }));

        const result = await InventoryService.confirmAudit(auditBin, adjustments, currentUser?.uid || 'auditor');

        if (result.success) {
            alert('Inventaire terminé. Stock mis à jour.');
            setAuditBatches([]);
            setAuditBin('');
        } else {
            alert('Erreur de mise à jour: ' + result.error);
        }
    };

    const generateLabels = () => {
        const newLabels = [];
        for (let i = 0; i < genCount; i++) {
            newLabels.push(`${genPrefix}${genStart + i}`);
        }
        setLabels(newLabels);
    };

    const actualDiffers = (batchId: string) => {
        const batch = auditBatches.find(b => b.id === batchId);
        if (!batch) return false;
        return auditAdjustments[batchId] !== batch.qty;
    };

    return (
        <div className="container section-padding">
            <h1 style={{ marginBottom: '2rem' }}>Gestion d'Entrepôt</h1>
            <div className="no-print" style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
                <button className={`btn ${activeTab === 'stow' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setActiveTab('stow')}>Réception</button>
                <button className={`btn ${activeTab === 'pick' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setActiveTab('pick')}>Recherche</button>
                <button className={`btn ${activeTab === 'audit' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setActiveTab('audit')}>Inventaire</button>
                <button className={`btn ${activeTab === 'generate' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setActiveTab('generate')}>Étiquettes QR</button>
            </div>

            {/* STOW TAB */}
            {activeTab === 'stow' && (
                <div style={{ maxWidth: '400px' }}>
                    <h3>Réceptionner un Article</h3>

                    <div id="reader" style={{ width: '100%', marginBottom: '1rem' }}></div>
                    {scanResult && <p style={{ color: 'green', fontSize: '0.9rem' }}>Scanné: {scanResult}</p>}

                    <div style={{ marginBottom: '1rem' }}>
                        <label>Emplacement (Scanner QR)</label>
                        <input
                            type="text"
                            value={stowBin}
                            onChange={e => setStowBin(e.target.value)}
                            className="form-control"
                            placeholder="e.g., A1"
                            style={{ width: '100%', padding: '0.5rem' }}
                        />
                    </div>
                    <div style={{ marginBottom: '1rem' }}>
                        <label>Produit</label>
                        <select
                            value={stowItem}
                            onChange={e => {
                                const selected = flavors.find(f => f.id === e.target.value);
                                setStowItem(e.target.value);
                                setStowItemName(selected?.name || '');
                            }}
                            className="form-control"
                            style={{ width: '100%', padding: '0.5rem' }}
                        >
                            <option value="">Choisir un produit...</option>
                            {flavors.map(f => (
                                <option key={f.id} value={f.id}>{f.name}</option>
                            ))}
                        </select>
                    </div>
                    <div style={{ marginBottom: '1rem' }}>
                        <label>Quantité</label>
                        <input
                            type="number"
                            value={stowQty}
                            onChange={e => setStowQty(e.target.value)}
                            className="form-control"
                            placeholder="10"
                            style={{ width: '100%', padding: '0.5rem' }}
                        />
                    </div>
                    <button onClick={handleStow} className="btn btn-primary" style={{ width: '100%' }}>Confirmer la Réception</button>
                </div>
            )}

            {/* PICK TAB */}
            {activeTab === 'pick' && (
                <div>
                    <h3>Rechercher un Article</h3>
                    <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
                        <input
                            type="text"
                            value={pickQuery}
                            onChange={e => setPickQuery(e.target.value)}
                            placeholder="Nom du produit..."
                            style={{ padding: '0.5rem', flex: 1 }}
                        />
                        <button onClick={handleSearch} className="btn btn-primary">Rechercher</button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
                        {pickResults.map(res => (
                            <div key={res.id} style={{ padding: '1rem', border: '1px solid #ddd', borderRadius: '8px', position: 'relative' }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>Emplacement: {res.bin}</div>
                                <div style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--color-primary)' }}>{res.flavorName}</div>
                                <div style={{ color: 'green', fontSize: '1.2rem' }}>{res.qty} Unités</div>
                                <div style={{ fontSize: '0.8rem', color: '#888', marginTop: '0.5rem' }}>
                                    Date de lot: {res.receivedDate?.seconds ? new Date(res.receivedDate.seconds * 1000).toLocaleDateString('fr-FR') : 'N/A'}
                                </div>
                            </div>
                        ))}
                    </div>
                    {pickResults.length === 0 && pickQuery && <p>Aucun article trouvé.</p>}
                </div>
            )}

            {/* AUDIT TAB */}
            {activeTab === 'audit' && (
                <div>
                    <h3>Comptage (Inventaire)</h3>
                    <p style={{ marginBottom: '1rem' }}>Scannez un emplacement pour vérifier son contenu.</p>

                    <div id="reader" style={{ width: '100%', maxWidth: '400px', marginBottom: '1rem' }}></div>

                    <div style={{ display: 'flex', gap: '1rem', marginBottom: '2rem', alignItems: 'center' }}>
                        <label>Emplacement:</label>
                        <input
                            type="text"
                            value={auditBin}
                            onChange={e => { setAuditBin(e.target.value); if (e.target.value) fetchBinContents(e.target.value); }}
                            placeholder="Scanner ou saisir..."
                            style={{ padding: '0.5rem' }}
                        />
                        <button onClick={() => fetchBinContents(auditBin)} className="btn btn-outline">Charger</button>
                    </div>

                    {auditBatches.length > 0 ? (
                        <div style={{ maxWidth: '600px' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '2rem' }}>
                                <thead>
                                    <tr style={{ borderBottom: '2px solid #ddd', textAlign: 'left' }}>
                                        <th style={{ padding: '0.5rem' }}>Article</th>
                                        <th style={{ padding: '0.5rem' }}>Qté Prévue</th>
                                        <th style={{ padding: '0.5rem' }}>Qté Réelle</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {auditBatches.map(batch => (
                                        <tr key={batch.id} style={{ borderBottom: '1px solid #eee' }}>
                                            <td style={{ padding: '0.5rem', fontWeight: 600 }}>{batch.flavorName}</td>
                                            <td style={{ padding: '0.5rem' }}>{batch.qty}</td>
                                            <td style={{ padding: '0.5rem' }}>
                                                <input
                                                    type="number"
                                                    value={auditAdjustments[batch.id]}
                                                    onChange={e => setAuditAdjustments({ ...auditAdjustments, [batch.id]: parseInt(e.target.value) || 0 })}
                                                    style={{ padding: '0.4rem', width: '80px', border: actualDiffers(batch.id) ? '2px solid orange' : '1px solid #ddd' }}
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <button onClick={handleAuditConfirm} className="btn btn-primary" style={{ width: '100%' }}>
                                Confirmer et Mettre à Jour
                            </button>
                        </div>
                    ) : (
                        auditBin && <p>Emplacement vide ou inexistant.</p>
                    )}
                </div>
            )}

            {/* GENERATE TAB */}
            {activeTab === 'generate' && (
                <div>
                    <h3>Générer des Étiquettes QR</h3>
                    <div style={{ marginBottom: '1rem', display: 'flex', gap: '1rem' }}>
                        <div>
                            <label>Préfixe</label>
                            <input
                                type="text"
                                value={genPrefix}
                                onChange={e => setGenPrefix(e.target.value)}
                                className="form-control"
                                style={{ width: '60px', padding: '0.4rem' }}
                            />
                        </div>
                        <div>
                            <label>Début</label>
                            <input
                                type="number"
                                value={genStart}
                                onChange={e => setGenStart(parseInt(e.target.value))}
                                className="form-control"
                                style={{ width: '80px', padding: '0.4rem' }}
                            />
                        </div>
                        <div>
                            <label>Nombre</label>
                            <input
                                type="number"
                                value={genCount}
                                onChange={e => setGenCount(parseInt(e.target.value))}
                                className="form-control"
                                style={{ width: '80px', padding: '0.4rem' }}
                            />
                        </div>
                        <button onClick={generateLabels} className="btn btn-primary" style={{ height: '38px', alignSelf: 'flex-end' }}>Générer</button>
                    </div>

                    <div id="printable-labels" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                        {labels.map((lbl, idx) => (
                            <div key={idx} style={{ border: '1px dashed #ccc', padding: '1rem', textAlign: 'center' }}>
                                <QRCode value={lbl} size={100} />
                                <div style={{ fontSize: '1.2rem', fontWeight: 'bold', marginTop: '0.5rem' }}>{lbl}</div>
                            </div>
                        ))}
                    </div>
                    {labels.length > 0 && (
                        <button onClick={() => window.print()} className="btn btn-outline" style={{ marginTop: '2rem' }}>Imprimer</button>
                    )}
                </div>
            )}
        </div>
    );
};

export default Warehouse;

