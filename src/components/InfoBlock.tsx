import React from 'react';
import { Link } from 'react-router-dom';

interface InfoBlockProps {
    image: string;
    title: string;
    description: string;
    ctaText: string;
    ctaLink: string;
    backgroundColor: string;
    textColor?: string;
    imagePosition?: 'left' | 'right';
}

const InfoBlock: React.FC<InfoBlockProps> = ({
    image,
    title,
    description,
    ctaText,
    ctaLink,
    backgroundColor,
    textColor = '#212121',
    imagePosition = 'left'
}) => {
    const isImageLeft = imagePosition === 'left';
    const [isMobile, setIsMobile] = React.useState(window.innerWidth <= 768);

    React.useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth <= 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    return (
        <section style={{
            display: 'flex',
            flexDirection: isMobile ? 'column' : 'row',
            backgroundColor: backgroundColor,
            color: textColor,
            overflow: 'hidden',
            width: '100%',
            marginBottom: '32px'
        }}>
            {/* Image Side */}
            <div style={{
                flex: 1,
                order: isMobile ? 1 : (isImageLeft ? 1 : 2), // Image always first on mobile
                minHeight: isMobile ? '300px' : '400px'
            }}>
                <img
                    src={image}
                    alt={title}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block'
                    }}
                />
            </div>

            {/* Content Side */}
            <div style={{
                flex: 1,
                order: isMobile ? 2 : (isImageLeft ? 2 : 1),
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                padding: isMobile ? '2rem 1rem' : '3rem',
                textAlign: 'center'
            }}>
                <h2 style={{
                    fontSize: isMobile ? '2.5rem' : '3.5rem',
                    marginBottom: '1.5rem',
                    fontWeight: 800,
                    letterSpacing: '2px', // Specific style often seen in SB headers
                    textTransform: 'uppercase'
                }}>
                    {title}
                </h2>
                <p style={{
                    fontSize: isMobile ? '1.2rem' : '1.5rem',
                    marginBottom: '2rem',
                    maxWidth: '600px',
                    lineHeight: '1.6'
                }}>
                    {description}
                </p>
                <Link
                    to={ctaLink}
                    className="btn"
                    style={{
                        padding: '10px 24px',
                        border: `1px solid ${textColor}`,
                        color: textColor,
                        backgroundColor: 'transparent',
                        fontSize: '1.1rem'
                    }}
                    onMouseOver={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.1)';
                    }}
                    onMouseOut={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                    }}
                >
                    {ctaText}
                </Link>
            </div>
        </section>
    );
};

export default InfoBlock;
