import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { jwtDecode } from 'jwt-decode';

import { Heading1, Heading2 } from '../Headings.jsx';
import { StripeElements } from '../context/StripeContext.jsx';
import { PaymentForm } from '../components/PaymentForm.jsx';
import { validateEmail } from '../utils/validation.js';

export function TicketPurchasePage() {
    const { showcaseId } = useParams();
    const navigate = useNavigate();

    const [showcase, setShowcase] = useState(null);
    const [clientSecret, setClientSecret] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [purchased, setPurchased] = useState(false);
    const [confirmationPending, setConfirmationPending] = useState(false);
    const [isMember, setIsMember] = useState(false);
    const [ticketCancelled, setTicketCancelled] = useState(false);
    const [email, setEmail] = useState('');
    const [emailError, setEmailError] = useState('');
    const [guestUserId, setGuestUserId] = useState(null);

    const accessToken = localStorage.getItem('accessToken');
    let decodedToken = null;
    if (typeof accessToken === 'string' && accessToken.trim() !== '') {
        try { decodedToken = jwtDecode(accessToken); }
        catch (err) { console.error('Invalid token:', err); }
    }
    const hasValidToken = Boolean(accessToken && decodedToken?.user_id);
    const isLoggedIn = hasValidToken;

    // Load showcase info + check existing ticket + membership
    useEffect(() => {
        const fetchShowcase = async () => {
            try {
                if (!hasValidToken) {
                    const showcaseRes = await axios.get(
                        `${import.meta.env.VITE_API_URL}/showcases/public/${showcaseId}`
                    );
                    setShowcase(showcaseRes.data);
                    return;
                }

                const [showcaseRes, ticketRes, subRes] = await Promise.all([
                        axios.get(
                            `${import.meta.env.VITE_API_URL}/showcases/${showcaseId}`,
                            { headers: { Authorization: `Bearer ${accessToken}` } }
                        ),
                        axios.get(
                            `${import.meta.env.VITE_API_URL}/showcases/${showcaseId}/my-ticket`,
                            { headers: { Authorization: `Bearer ${accessToken}` } }
                        ),
                        axios.get(
                            `${import.meta.env.VITE_API_URL}/stripe/subscription-status`,
                            { headers: { Authorization: `Bearer ${accessToken}` } }
                        ),
                    ]);
                setShowcase(showcaseRes.data);
                setIsMember(subRes.data?.subscribed === true);

                const ticket = ticketRes.data.ticket;
                if (ticket && ticket.ticket_status !== 'cancelled') {
                    setPurchased(true);
                } else if (ticket?.ticket_status === 'cancelled') {
                    setTicketCancelled(true);
                }
            } catch (err) {
                console.error('Fetch showcase error:', err);
                setError('Could not load showcase details.');
            } finally {
                setLoading(false);
            }
        };
        fetchShowcase();
    }, [showcaseId, accessToken, hasValidToken]);

    const handleBuyTicket = async () => {
        setError(null);
        setEmailError('');

        if (!isLoggedIn) {
            const validationError = validateEmail(email);
            if (validationError) {
                setEmailError(validationError);
                return;
            }
        }

        try {
            const res = isLoggedIn
                ? await axios.post(
                    `${import.meta.env.VITE_API_URL}/stripe/buy-ticket/${showcaseId}`,
                    {},
                    { headers: { Authorization: `Bearer ${accessToken}` } }
                )
                : await axios.post(
                    `${import.meta.env.VITE_API_URL}/stripe/public/buy-ticket/${showcaseId}`,
                    { email: email.trim() }
                );
            setClientSecret(res.data.clientSecret);
            if (res.data.userId) setGuestUserId(res.data.userId);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to initiate payment');
        }
    };

    const handlePaymentSuccess = async ({ paymentIntentId } = {}) => {
        setClientSecret(null);
        if (!paymentIntentId) {
            setConfirmationPending(true);
            return;
        }
        try {
            if (isLoggedIn) {
                await axios.post(
                    `${import.meta.env.VITE_API_URL}/stripe/confirm-ticket/${showcaseId}`,
                    { paymentIntentId },
                    { headers: { Authorization: `Bearer ${accessToken}` } }
                );
            } else {
                await axios.post(
                    `${import.meta.env.VITE_API_URL}/stripe/public/confirm-ticket/${showcaseId}`,
                    { email: email.trim(), paymentIntentId }
                );
            }
        } catch (err) {
            console.error('confirm-ticket error:', err);
            setConfirmationPending(true);
            return;
        }
        setPurchased(true);
    };

    if (loading) return <div>Loading…</div>;

    const stackStyle = { display: 'flex', flexDirection: 'column', alignItems: 'stretch' };
    const isPastShowcase = showcase?.showcase_date
        ? new Date(showcase.showcase_date) < new Date()
        : false;

    if (purchased) {
        return (
            <>
                <Heading1 text="Showcase Ticket" />
                <div className="EdgeBox" style={stackStyle}>
                    <Heading2 text="You've got a ticket!" />
                    <p className="RSVPDetailText">
                        {showcase?.showcase_name} — your ticket is ready.
                    </p>
                    {!isLoggedIn && guestUserId && (
                        <p className="RSVPDetailText">
                            We saved it under {email.trim()}. Check your email for ticket details.
                        </p>
                    )}
                    <div className="logInButtonContainer" style={{ marginTop: '1rem' }}>
                        <button className="logInButton" onClick={() => navigate(`/showcases/${showcaseId}/ticket/view`)}>
                            View Ticket
                        </button>
                    </div>
                </div>
            </>
        );
    }

    if (confirmationPending) {
        return (
            <div className="EdgeBox" style={stackStyle}>
                <Heading1 text="Payment Processing" />
                <Heading2 text="We are confirming your ticket." />
                <p className="RSVPDetailText">Check your showcase ticket before trying another payment.</p>
                <button className="logInButton" onClick={() => navigate(`/showcases/${showcaseId}`)}>Back to Showcase</button>
            </div>
        );
    }

    if (isPastShowcase) {
        return (
            <>
                <Heading1 text="Showcase Archive" />
                <div className="EdgeBox" style={stackStyle}>
                    <Heading2 text="Ticket sales have ended" />
                    <p className="RSVPDetailText">
                        {showcase?.showcase_name} has already taken place.
                    </p>
                    <div className="logInButtonContainer" style={{ marginTop: '1rem' }}>
                        <button className="logInButton" onClick={() => navigate(`/showcases/${showcaseId}?view=archive`)}>
                            View Archive
                        </button>
                    </div>
                </div>
            </>
        );
    }

    if (ticketCancelled) {
        return (
            <div className="EdgeBox" style={stackStyle}>
                <Heading1 text="Ticket Cancelled" />
                <p className="RSVPDetailText">Ticket cancelled. Contact <Link to="/contact" className="lockedTooltipRegisterLink">support</Link> for help.</p>
                <button className="logInButton" onClick={() => navigate(`/showcases/${showcaseId}`)}>Back to Showcase</button>
            </div>
        );
    }

    if (isMember) {
        return (
            <>
                <Heading1 text="Showcase Ticket" />
                <div className="EdgeBox" style={stackStyle}>
                    <Heading2 text="Included with Membership" />
                    <p className="RSVPDetailText">
                        {showcase?.showcase_name} — your membership includes showcase tickets.
                    </p>
                    <div className="logInButtonContainer" style={{ marginTop: '1rem' }}>
                        <button className="logInButton" onClick={() => navigate(`/showcases/${showcaseId}`)}>
                            Back to Showcase
                        </button>
                    </div>
                </div>
            </>
        );
    }

    if (clientSecret) {
        return (
            <>
                <Heading1 text="Showcase Ticket" />
                <div className="EdgeBox" style={stackStyle}>
                    <Heading2 text={showcase?.showcase_name || 'Showcase'} />
                    <p className="RSVPDetailText" style={{ marginBottom: '1rem' }}>
                        One-time ticket — $30.00
                    </p>
                    {!isLoggedIn && (
                        <p className="RSVPDetailText" style={{ marginBottom: '1rem' }}>
                            Receipt and ticket details will be sent to {email.trim()}.
                        </p>
                    )}
                    <StripeElements clientSecret={clientSecret}>
                        <PaymentForm
                            submitLabel="Buy Ticket — $30"
                            onSuccess={handlePaymentSuccess}
                            onError={(msg) => setError(msg)}
                        />
                    </StripeElements>
                    {error && <p style={{ color: '#ff4444', marginTop: '0.5rem' }}>{error}</p>}
                </div>
            </>
        );
    }

    return (
        <>
            <Heading1 text="Showcase Ticket" />
            <div className="EdgeBox" style={stackStyle}>
                <Heading2 text={showcase?.showcase_name || 'Showcase'} />
                {showcase?.showcase_date && (
                    <p className="RSVPDetailText">
                        {new Date(showcase.showcase_date).toLocaleDateString('en-US', {
                            weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
                        })}
                    </p>
                )}
                {showcase?.showcase_location && (
                    <p className="RSVPDetailText">{showcase.showcase_location}</p>
                )}

                <p className="RSVPDetailText" style={{ marginTop: '1rem' }}>
                    Single showcase ticket — <strong>$30.00</strong>
                </p>

                {!isLoggedIn && (
                    <>
                        <input
                            className={`textInput ${emailError ? 'textInputError' : ''}`}
                            type="email"
                            placeholder="Email for ticket delivery"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                if (emailError) setEmailError('');
                                if (error) setError(null);
                            }}
                        />
                        {emailError && <p className="formInlineError">{emailError}</p>}
                    </>
                )}

                <div className="logInButtonContainer" style={{ marginTop: '1rem' }}>
                    <button className="logInButton" onClick={handleBuyTicket}>
                        Buy Ticket
                    </button>
                </div>

                {error && <p style={{ color: '#ff4444', marginTop: '0.5rem' }}>{error}</p>}
            </div>
        </>
    );
}
