import React, { useState, useRef, useEffect } from 'react';
import { getGenerativeModel } from 'firebase/ai';
import { ai, db } from '../firebase';
import { collection, getDocs } from 'firebase/firestore';

interface Message {
    role: 'user' | 'model';
    text: string;
}

const ChatWidget: React.FC = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [chatSession, setChatSession] = useState<any>(null);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!isOpen || chatSession) return;

        const initChat = async () => {
            let menuContext = '';
            try {
                const flavorsSnap = await getDocs(collection(db, 'flavors'));
                const flavors = flavorsSnap.docs.map(doc => {
                    const d = doc.data();
                    return `- ${d.name}: ${d.description || ''} ($${(d.price / 100).toFixed(2)})${d.popular ? ' [POPULAR]' : ''}`;
                });
                menuContext = flavors.join('\n');
            } catch {
                menuContext = 'Menu data unavailable.';
            }

            const model = getGenerativeModel(ai, {
                model: 'gemini-2.0-flash',
                systemInstruction: `You are a friendly, helpful assistant for SCOOPS Ice Cream Kinshasa.
You help customers with questions about the menu, flavors, ingredients, and recommendations.
Keep responses concise (2-3 sentences max). Be warm and enthusiastic about ice cream.
Respond in the same language the customer uses (French or English). You can greet in Lingala (Mbote!).

CURRENT MENU:
${menuContext}

STORE INFO:
- Name: SCOOPS Ice Cream Kinshasa
- Location: Kinshasa, RDC — points de vente à Gombe, Bandalungwa, Lemba, Masina, Ngaliema, Matete
- Formats: Cornet (cone), Pot (cup), Sachet glacé (frozen bag popsicle — iconic in Kinshasa)
- Ordering: Available online and in-store
- Loyalty: Earn 1 point per dollar spent, redeem 50 points for $5 off
- Available flavors: Chocolat, Vanille, Fraise, Citron, Banane (only 2 active per day — check menu for today's selection)
- All prices in USD

If asked about allergens or dietary info you don't have, say you'll check with the team and suggest they ask in-store.
If asked about things unrelated to ice cream or the shop, politely redirect.`,
            });

            const session = model.startChat({ history: [] });
            setChatSession(session);

            setMessages([{
                role: 'model',
                text: 'Mbote! Bienvenue chez SCOOPS Kinshasa! Comment puis-je vous aider? Je peux vous parler de nos saveurs tropicales, faire des recommandations, ou répondre à vos questions.',
            }]);
        };

        initChat();
    }, [isOpen, chatSession]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    useEffect(() => {
        if (isOpen) inputRef.current?.focus();
    }, [isOpen]);

    const sendMessage = async () => {
        const text = input.trim();
        if (!text || !chatSession || loading) return;

        setMessages(prev => [...prev, { role: 'user', text }]);
        setInput('');
        setLoading(true);

        try {
            const result = await chatSession.sendMessage(text);
            const responseText = result.response.text();
            setMessages(prev => [...prev, { role: 'model', text: responseText }]);
        } catch (err) {
            console.error('Chat error:', err);
            setMessages(prev => [...prev, {
                role: 'model',
                text: 'Desole, une erreur est survenue. Veuillez reessayer.',
            }]);
        }
        setLoading(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    return (
        <>
            {/* Chat Panel */}
            {isOpen && (
                <div style={{
                    position: 'fixed',
                    bottom: '90px',
                    left: '20px',
                    width: 'min(370px, calc(100vw - 40px))',
                    height: 'min(480px, calc(100vh - 140px))',
                    backgroundColor: 'white',
                    borderRadius: '16px',
                    boxShadow: '0 8px 30px rgba(0,0,0,0.2)',
                    zIndex: 9998,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                }}>
                    {/* Header */}
                    <div style={{
                        backgroundColor: 'var(--color-primary)',
                        color: 'white',
                        padding: '1rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                    }}>
                        <div>
                            <div style={{ fontWeight: 700, fontSize: '1rem' }}>SCOOPS Kinshasa</div>
                            <div style={{ fontSize: '0.75rem', opacity: 0.85 }}>Powered by Gemini AI</div>
                        </div>
                        <button
                            onClick={() => setIsOpen(false)}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: 'white',
                                fontSize: '1.3rem',
                                cursor: 'pointer',
                                padding: '4px',
                            }}
                        >
                            ✕
                        </button>
                    </div>

                    {/* Messages */}
                    <div style={{
                        flex: 1,
                        overflowY: 'auto',
                        padding: '0.75rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.5rem',
                        backgroundColor: '#f8f9fa',
                    }}>
                        {messages.map((msg, i) => (
                            <div
                                key={i}
                                style={{
                                    alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                                    maxWidth: '85%',
                                    padding: '0.6rem 0.9rem',
                                    borderRadius: msg.role === 'user'
                                        ? '14px 14px 4px 14px'
                                        : '14px 14px 14px 4px',
                                    backgroundColor: msg.role === 'user'
                                        ? 'var(--color-primary)'
                                        : 'white',
                                    color: msg.role === 'user' ? 'white' : 'var(--color-text)',
                                    fontSize: '0.9rem',
                                    lineHeight: 1.4,
                                    boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                                }}
                            >
                                {msg.text}
                            </div>
                        ))}
                        {loading && (
                            <div style={{
                                alignSelf: 'flex-start',
                                padding: '0.6rem 0.9rem',
                                borderRadius: '14px 14px 14px 4px',
                                backgroundColor: 'white',
                                fontSize: '0.9rem',
                                color: '#999',
                            }}>
                                ...
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input */}
                    <div style={{
                        padding: '0.6rem',
                        borderTop: '1px solid #eee',
                        display: 'flex',
                        gap: '0.5rem',
                        backgroundColor: 'white',
                    }}>
                        <input
                            ref={inputRef}
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Posez votre question..."
                            disabled={loading}
                            style={{
                                flex: 1,
                                padding: '0.6rem 0.8rem',
                                borderRadius: '20px',
                                border: '1px solid #ddd',
                                fontSize: '0.9rem',
                                outline: 'none',
                            }}
                        />
                        <button
                            onClick={sendMessage}
                            disabled={loading || !input.trim()}
                            style={{
                                backgroundColor: 'var(--color-primary)',
                                color: 'white',
                                border: 'none',
                                borderRadius: '50%',
                                width: '38px',
                                height: '38px',
                                cursor: loading || !input.trim() ? 'default' : 'pointer',
                                opacity: loading || !input.trim() ? 0.5 : 1,
                                fontSize: '1.1rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            &#9654;
                        </button>
                    </div>
                </div>
            )}

            {/* Floating Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    position: 'fixed',
                    bottom: '20px',
                    left: '20px',
                    width: '56px',
                    height: '56px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--color-primary)',
                    color: 'white',
                    border: 'none',
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                    fontSize: '1.5rem',
                    zIndex: 9998,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'transform 0.2s',
                }}
                onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
            >
                {isOpen ? '✕' : '💬'}
            </button>
        </>
    );
};

export default ChatWidget;
