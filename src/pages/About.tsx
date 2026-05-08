import React from 'react';

const About: React.FC = () => {
    return (
        <div className="container section-padding">
            <div style={{ maxWidth: '800px', margin: '0 auto', textAlign: 'center' }}>
                <h1 style={{ fontSize: '3rem', marginBottom: '2rem' }}>Notre Histoire</h1>
                <p style={{ fontSize: '1.2rem', marginBottom: '2rem', lineHeight: '1.8' }}>
                    Bienvenue chez SCOOPS Kinshasa! Née au coeur de la capitale congolaise, notre glacerie propose 5 saveurs — chocolat, vanille, fraise, citron et banane — dont 2 sont sélectionnées chaque jour pour vous offrir la fraîcheur parfaite.
                </p>
                <p style={{ fontSize: '1.2rem', marginBottom: '2rem', lineHeight: '1.8' }}>
                    De Gombe à Masina, de Bandalungwa à Lemba, de Ngaliema à Matete — SCOOPS est la glace de tout Kinshasa. En cornet, en pot ou en sachet glacé, nos glaces rafraîchissent la ville sous le soleil de Kin.
                </p>
                <p style={{ fontSize: '1.2rem', marginBottom: '2rem', lineHeight: '1.8' }}>
                    Nous croyons en la communauté, en la qualité et en le pouvoir d'une bonne glace pour égayer la journée. Mbote na bino nyonso!
                </p>
                <img
                    src="https://images.unsplash.com/photo-1556910103-1c02745a30bf?auto=format&fit=crop&w=1000&q=80"
                    alt="SCOOPS Kinshasa"
                    style={{ width: '100%', borderRadius: '20px', marginTop: '2rem' }}
                />
            </div>
        </div>
    );
};

export default About;
