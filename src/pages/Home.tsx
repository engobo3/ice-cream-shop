import React from 'react';
import InfoBlock from '../components/InfoBlock';

const Home: React.FC = () => {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>

            {/* Section 1: Hero — Kinshasa Heat */}
            <InfoBlock
                image="https://images.unsplash.com/photo-1549395156-e8c1e9966ca3?auto=format&fit=crop&w=800&q=80"
                title="Rafraîchissez-vous à la Kinoise"
                description="Sous le soleil de Kin, rien ne vaut une glace SCOOPS. Chocolat, vanille, fraise, citron, banane — 2 saveurs fraîches chaque jour!"
                ctaText="Voir le Menu"
                ctaLink="/menu"
                backgroundColor="#5B2C0E"
                textColor="#ffffff"
                imagePosition="right"
            />

            {/* Section 2: Fidélité */}
            <InfoBlock
                image="https://images.unsplash.com/photo-1517263904808-5dc8b43d1c2f?auto=format&fit=crop&w=800&q=80"
                title="Fidélité SCOOPS Kin"
                description="Gagnez des points à chaque achat et échangez-les contre des glaces gratuites. Rejoignez le programme fidélité!"
                ctaText="S'inscrire"
                ctaLink="/signup"
                backgroundColor="#FFF3E6"
                textColor="#5B2C0E"
                imagePosition="left"
            />

            {/* Section 3: Featured — Daily Selection */}
            <InfoBlock
                image="https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80"
                title="2 Saveurs Fraîches Chaque Jour"
                description="Chocolat, vanille, fraise, citron ou banane — découvrez les 2 saveurs du jour! En cornet, pot ou sachet glacé."
                ctaText="Commander"
                ctaLink="/menu"
                backgroundColor="#FFF8F0"
                textColor="#5B2C0E"
                imagePosition="right"
            />

            {/* Section 4: Community — Kinshasa Neighborhoods */}
            <InfoBlock
                image="https://images.unsplash.com/photo-1516559828984-fb3b99548b21?auto=format&fit=crop&w=800&q=80"
                title="De Gombe à Masina"
                description="De Bandalungwa à Lemba, de Ngaliema à Matete — SCOOPS est la glace de tout Kinshasa. Trouvez votre point de vente le plus proche!"
                ctaText="Nos Points de Vente"
                ctaLink="/about"
                backgroundColor="#5B2C0E"
                textColor="#ffffff"
                imagePosition="left"
            />

            <div style={{
                textAlign: 'center',
                padding: '4rem 2rem',
                backgroundColor: 'white',
                borderTop: '1px solid #e0e0e0'
            }}>
                <p style={{ maxWidth: '600px', margin: '0 auto 1.5rem', fontSize: '1.2rem', lineHeight: '1.6' }}>
                    *Dans nos points de vente participants. Voir scoops-kin.com pour les détails du programme fidélité.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem' }}>
                    <a href="#" style={{ fontWeight: 600 }}>Politique de Confidentialité</a>
                    <span>|</span>
                    <a href="#" style={{ fontWeight: 600 }}>Conditions d'Utilisation</a>
                </div>
            </div>

        </div>
    );
};

export default Home;
