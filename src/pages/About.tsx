import React from 'react';

const About: React.FC = () => {
    return (
        <div className="container section-padding">
            <div style={{ maxWidth: '800px', margin: '0 auto', textAlign: 'center' }}>
                <h1 style={{ fontSize: '3rem', marginBottom: '2rem' }}>Notre Histoire</h1>
                <p style={{ fontSize: '1.2rem', marginBottom: '2rem', lineHeight: '1.8' }}>
                    Bienvenue chez SCOOPS, où la passion rencontre la crème. Fondée en 2024, nous avons commencé avec une mission simple : créer les glaces les plus authentiques et riches en saveurs, en utilisant uniquement les meilleurs ingrédients biologiques.
                </p>
                <p style={{ fontSize: '1.2rem', marginBottom: '2rem', lineHeight: '1.8' }}>
                    Chaque lot est baratté avec amour dans notre cuisine locale. Nous croyons en la durabilité, la communauté et le pouvoir d'une boule parfaite pour égayer la journée de chacun.
                </p>
                <img
                    src="https://images.unsplash.com/photo-1556910103-1c02745a30bf?auto=format&fit=crop&w=1000&q=80"
                    alt="Ice cream shop interior"
                    style={{ width: '100%', borderRadius: '20px', marginTop: '2rem' }}
                />
            </div>
        </div>
    );
};

export default About;
