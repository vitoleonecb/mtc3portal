import React, { useState, useEffect, useMemo, useCallback } from "react";
import axios from "axios";
import { jwtDecode } from "jwt-decode";
import { useParams, Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { formatUtcMysqlWorkshopDate, parseUtcMysqlWorkshopDate } from "../utils/workshopDate.js";

import { Heading1, Heading2, CurrentWorkshopHeading } from "../Headings.jsx";
import { WorkshopCard, CreateButton, WhenWhereRow } from "../Buttons.jsx";
import { DropDown } from "../Buttons.jsx";
import { ClockIcon, LocationIcon } from "../Icons.jsx";
import { Eye, UserPlus } from "lucide-react";
import { TroupeCardFigure, selectTroupeCast } from "../components/TroupeFigure.jsx";
import { createRng, pickFrom } from "../utils/random.js";
import { MysqlDateInput } from "../DateInput.jsx";
import { useOverlay } from "../context/OverlayContext.jsx";
import { ErrorOverlay } from "../components/ErrorOverlay.jsx";
import { classifyError } from "../errors/errorRegistry.js";
import { ArchiveViewToggle } from "../components/ArchiveViewToggle.jsx";

function isRealWorkshopDate(value) {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!match) return false;

    const [, yearText, monthText, dayText, hourText = "00", minuteText = "00", secondText = "00"] = match;
    const year = Number(yearText);
    const month = Number(monthText);
    const day = Number(dayText);
    const hour = Number(hourText);
    const minute = Number(minuteText);
    const second = Number(secondText);

    if (year < 1000 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
        return false;
    }

    return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function ShowcaseDetailPage() {
    const { showcaseId } = useParams();
    const { key: locationKey } = useLocation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get("view") === "archive" ? "archive" : "current";

    const [showcase, setShowcase] = useState(null);
    const [now, setNow] = useState(() => Date.now());
    const [workshops, setWorkshops] = useState([]);
    const [ticket, setTicket] = useState(null);
    const [isMember, setIsMember] = useState(false);
    const [loading, setLoading] = useState(true);
    const [currentRsvpStatus, setCurrentRsvpStatus] = useState(null);
    const [isAdmin, setIsAdmin] = useState(false);

    // ── Workshop creation form state ──
    const [createFormSelected, setCreateFormSelected] = useState(false);
    const [currentStep, setCurrentStep] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [workshopDateError, setWorkshopDateError] = useState("");
    const [workshopCreateForm, setWorkshopCreateForm] = useState({
        workshopName: '',
        workshopDescription: '',
        workshopTime: '',
        workshopLocation: '',
        workshopStyle: '',
    });

    const { show } = useOverlay();
    const accessToken = localStorage.getItem("accessToken");

    let decodedToken = null;
    if (typeof accessToken === "string" && accessToken.trim() !== "") {
        try { decodedToken = jwtDecode(accessToken); }
        catch (err) { console.error("Invalid token:", err); }
    }
    const userId = decodedToken?.user_id;
    const hasValidToken = Boolean(accessToken && userId);
    const isLoggedIn = hasValidToken && decodedToken?.user_type !== "guest";

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    // ── Fetch showcase detail + workshops + subscription status ──
    const fetchDetail = useCallback(async () => {
        try {
            if (!isLoggedIn) {
                const showcaseRes = await axios.get(
                    `${import.meta.env.VITE_API_URL}/showcases/public/${showcaseId}`
                );
                setShowcase(showcaseRes.data);
                setWorkshops(showcaseRes.data.workshops || []);
                setTicket(null);
                setIsMember(false);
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
            const data = showcaseRes.data;
            setShowcase(data);
            setWorkshops(data.workshops || []);
            setTicket(ticketRes.data.ticket);
            setIsMember(subRes.data?.subscribed === true);
        } catch (err) {
            console.error("Fetch showcase detail error:", err);
        } finally {
            setLoading(false);
        }
    }, [accessToken, isLoggedIn, showcaseId]);

    useEffect(() => { fetchDetail(); }, [fetchDetail]);

    useEffect(() => {
        const nextCutoff = [showcase?.showcase_date, ...workshops.map((workshop) => workshop.workshop_date)]
            .map((value) => new Date(value).getTime())
            .filter((value) => Number.isFinite(value) && value > Date.now())
            .sort((a, b) => a - b)[0];
        if (nextCutoff == null) return undefined;
        const timer = window.setTimeout(fetchDetail, Math.min(nextCutoff - Date.now() + 500, 2147483647));
        return () => window.clearTimeout(timer);
    }, [showcase?.showcase_date, workshops, fetchDetail]);

    // ── Admin check ──
    useEffect(() => {
        if (!userId || !isLoggedIn) return;
        const fetchAdmin = async () => {
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_API_URL}/users/${userId}/isadmin`,
                    { headers: { Authorization: `Bearer ${accessToken}` } }
                );
                if (res.data > 0) setIsAdmin(true);
            } catch (err) {
                console.error("Admin check error:", err);
            }
        };
        fetchAdmin();
    }, [userId, accessToken, isLoggedIn]);

    // ── Workshop groups ──
    const { currentWorkshop, upcomingWorkshops, pastWorkshops } = useMemo(() => {
        const future = workshops
            .filter(w => new Date(w.workshop_date) >= now)
            .sort((a, b) => new Date(a.workshop_date) - new Date(b.workshop_date));
        const past = workshops
            .filter(w => new Date(w.workshop_date) < now)
            .sort((a, b) => new Date(b.workshop_date) - new Date(a.workshop_date));

        return {
            currentWorkshop: future[0] || null,
            upcomingWorkshops: future.slice(1),
            pastWorkshops: past,
        };
    }, [workshops, now]);

    // ── RSVP status for current workshop ──
    useEffect(() => {
        if (!currentWorkshop || !userId || !isLoggedIn) { setCurrentRsvpStatus(null); return; }
        const fetchRsvp = async () => {
            try {
                const res = await axios.get(
                    `${import.meta.env.VITE_API_URL}/workshops/${currentWorkshop.workshop_id}/rsvp/${userId}/status`,
                    { headers: { Authorization: `Bearer ${accessToken}` } }
                );
                if (res.data?.length === 1) {
                    setCurrentRsvpStatus(
                        res.data[0].rsvp_confirmation_status === "confirmed" ? "confirmed" : "unconfirmed"
                    );
                } else {
                    setCurrentRsvpStatus(null);
                }
            } catch { setCurrentRsvpStatus(null); }
        };
        fetchRsvp();
    }, [currentWorkshop, userId, accessToken, isLoggedIn]);

    const formatDate = (datetime) => format(new Date(datetime), "EEEE 'at' h:mm a | MM-dd-yyyy");

    function previewDate(d) {
        if (!d) return "—";
        return formatUtcMysqlWorkshopDate(d) || d;
    }

    // ── Workshop creation helpers ──
    function handleFieldChange(e) {
        const { name, value } = e.target;
        setWorkshopCreateForm(prev => ({ ...prev, [name]: value }));
    }

    function handleDateChange(nextValue) {
        if (!isRealWorkshopDate(nextValue)) {
            setWorkshopCreateForm(prev => ({ ...prev, workshopTime: '' }));
            setWorkshopDateError("Choose a real workshop date before continuing.");
            return;
        }

        if (showcase?.showcase_date && parseUtcMysqlWorkshopDate(nextValue) > new Date(showcase.showcase_date)) {
            setWorkshopCreateForm(prev => ({ ...prev, workshopTime: '' }));
            setWorkshopDateError(`Workshop date cannot be after the showcase date (${formatDate(showcase.showcase_date)}).`);
            return;
        }

        setWorkshopCreateForm(prev => ({ ...prev, workshopTime: nextValue }));
        setWorkshopDateError("");
    }

    function handleStyleSelect(option) {
        setWorkshopCreateForm(prev => ({ ...prev, workshopStyle: option }));
    }

    function isWorkshopDateValid() {
        if (!isRealWorkshopDate(workshopCreateForm.workshopTime)) return false;
        if (!showcase?.showcase_date) return true;
        return parseUtcMysqlWorkshopDate(workshopCreateForm.workshopTime) <= new Date(showcase.showcase_date);
    }

    function isStepValid(stepIndex) {
        switch (stepIndex) {
            case 0: return workshopCreateForm.workshopName.trim().length > 0;
            case 1: return workshopCreateForm.workshopDescription.trim().length > 0;
            case 2: return isWorkshopDateValid();
            case 3: return workshopCreateForm.workshopLocation.trim().length > 0;
            case 4: return workshopCreateForm.workshopStyle.trim().length > 0;
            default: return true;
        }
    }

    function next() {
        if (!isStepValid(currentStep)) {
            if (currentStep === 2) {
                setWorkshopDateError(workshopDateError || "Choose a real workshop date before continuing.");
            }
            return;
        }
        setWorkshopDateError("");
        setCurrentStep(s => Math.min(s + 1, 4));
    }

    function back() {
        setCurrentStep(s => Math.max(s - 1, 0));
    }

    async function createWorkshop() {
        if (!isStepValid(currentStep)) return;
        if (!isWorkshopDateValid()) {
            setWorkshopDateError(workshopDateError || "Choose a real workshop date before creating the workshop.");
            setCurrentStep(2);
            return;
        }
        setSubmitting(true);
        try {
            const payload = {
                workshop_name: workshopCreateForm.workshopName,
                workshop_description: workshopCreateForm.workshopDescription,
                workshop_date: workshopCreateForm.workshopTime,
                workshop_location: workshopCreateForm.workshopLocation,
                workshop_public: workshopCreateForm.workshopStyle === 'Outdoors' ? 1 : 0,
                showcase_id: Number(showcaseId),
            };

            await axios.post(
                `${import.meta.env.VITE_API_URL}/workshops`,
                payload,
                { headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` } }
            );

            // Re-fetch showcase detail to refresh workshops list
            await fetchDetail();

            setWorkshopCreateForm({ workshopName: '', workshopDescription: '', workshopTime: '', workshopLocation: '', workshopStyle: '' });
            setCurrentStep(0);
            setCreateFormSelected(false);
        } catch (err) {
            const classification = classifyError(err, { hint: "WORKSHOP_CREATE_FAILED" });
            show(<ErrorOverlay classification={classification} />);
        } finally {
            setSubmitting(false);
        }
    }

    // ── Workshop decorations ──
    const workshopDecorations = useMemo(() => {
        const DECORATION_PROB = 0.25;
        const placements = [
            "cardDecoration-top-right", "cardDecoration-top-left",
            "cardDecoration-edge-right", "cardDecoration-edge-left",
        ];
        const map = {};
        let castCount = 0;
        workshops.forEach((workshop) => {
            const rng = createRng(`workshop-${workshop.workshop_id}-${locationKey}`);
            if (rng() < DECORATION_PROB) {
                const placement = pickFrom(rng, placements);
                if (!placement) return;
                const cast = selectTroupeCast(rng);
                if (castCount < 3) {
                    castCount += 1;

                    map[workshop.workshop_id] = (
                        <div className={`cardDecoration ${placement} mtc-troupe-depth-${cast.depth}`}
                            style={{ transform: "none", transformOrigin: "center center" }}>
                            <TroupeCardFigure cast={cast} />
                        </div>
                    );
                }
            }
        });
        return map;
    }, [workshops, locationKey]);

    const getDecoration = (id) => workshopDecorations[id] || null;

    // ── Claim membership ticket (for active subscribers with no ticket) ──
    const handleClaimMembershipTicket = async () => {
        try {
            const res = await axios.post(
                `${import.meta.env.VITE_API_URL}/showcases/${showcaseId}/claim-membership-ticket`,
                {},
                { headers: { Authorization: `Bearer ${accessToken}` } }
            );
            setTicket(res.data.ticket);
        } catch (err) {
            console.error("Claim membership ticket error:", err);
        }
    };

    if (loading) return <div>Loading…</div>;
    if (!showcase) return <Heading1 text="Showcase not found" />;

    const showcaseDateLabel = showcase.showcase_date
        ? formatDate(showcase.showcase_date)
        : '—';
    const isPastShowcase = showcase.showcase_date
        ? new Date(showcase.showcase_date) < now
        : false;
    const workshopView = isPastShowcase ? "archive" : view;

    const hasTicket = ticket && ticket.ticket_status !== 'cancelled';
    const hasCancelledTicket = ticket?.ticket_status === 'cancelled';

    // Derive card background color based on ticket state
    const showcaseCardColor = isPastShowcase
        ? '#D9D9D9'
        : hasTicket ? '#57A15E' : isMember ? '#D2A478' : '#994242';

    // ── Container click handler ──
    const handleCardClick = () => {
        if (isPastShowcase || hasCancelledTicket) return;
        if (hasTicket) {
            navigate(`/showcases/${showcaseId}/ticket/view`);
        } else if (isMember) {
            handleClaimMembershipTicket();
        } else {
            navigate(`/showcases/${showcaseId}/ticket`);
        }
    };

    const changeWorkshopView = (nextView) => {
        const nextParams = new URLSearchParams(searchParams);
        if (nextView === "archive") nextParams.set("view", "archive");
        else nextParams.delete("view");
        setSearchParams(nextParams);
    };

    const renderWorkshopCard = (workshop, allowPreview) => {
        const isPastWorkshop = new Date(workshop.workshop_date) < now;
        const card = (
            <WorkshopCard
                workshopName={workshop.workshop_name}
                workshopDescription={workshop.workshop_description}
                workshopDate={formatDate(workshop.workshop_date)}
                workshopLocation={isLoggedIn ? workshop.workshop_location : undefined}
                workshopPublic={!!workshop.workshop_public}
                decoration={getDecoration(workshop.workshop_id)}
                locationLocked={!isLoggedIn}
                showArrow={isLoggedIn}
                actions={!isLoggedIn && (allowPreview || !isPastWorkshop) ? (
                    <>
                        {allowPreview && (
                            <Link
                                to={`/?workshopId=${workshop.workshop_id}#workshop-preview`}
                                className="publicWorkshopAction publicWorkshopAction--preview"
                            >
                                <Eye size={16} strokeWidth={1.8} aria-hidden="true" />
                                <span>{workshop.respond_available && !isPastWorkshop ? "Respond" : "Preview"}</span>
                            </Link>
                        )}
                        {!isPastWorkshop && (
                            <Link to="/register" className="publicWorkshopAction publicWorkshopAction--join">
                                <UserPlus size={16} strokeWidth={1.8} aria-hidden="true" />
                                <span>Sign Up</span>
                            </Link>
                        )}
                    </>
                ) : null}
            />
        );

        if (!isLoggedIn) return <div key={workshop.workshop_id}>{card}</div>;
        return (
            <div key={workshop.workshop_id} className="cardLink">
                <Link to={`/workshops/${workshop.workshop_id}/modules`} className="linkNoUnderLine">
                    {card}
                </Link>
            </div>
        );
    };

    return (
        <>
            <Heading1 text={showcase.showcase_name} />

            {/* ── Showcase info + ticket ── */}
            <div
                className={`workshopCardContainer showcaseDetailCard ${isPastShowcase || hasCancelledTicket ? "showcaseDetailCard--past" : ""}`.trim()}
                style={{ display: 'flex', flexDirection: 'row', alignItems: 'stretch', gap: '1rem', backgroundColor: showcaseCardColor }}
                onClick={isPastShowcase ? undefined : handleCardClick}
            >
                {/* Left column: details */}
                <div style={{ flex: 1, padding: '0 1rem' }}>
                    <WhenWhereRow icon={<ClockIcon size={14} />} label={showcaseDateLabel} />
                    {showcase.showcase_location && (
                        <WhenWhereRow icon={<LocationIcon size={14} />} label={showcase.showcase_location} />
                    )}
                </div>

                {/* Right column: ticket action */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'stretch', gap: '0.5rem', padding: '0 1rem' }}>
                    {isPastShowcase ? (
                        <span className="showcaseArchivedLabel">
                            Archived
                        </span>
                    ) : hasCancelledTicket ? (
                        <span className="showcaseArchivedLabel showcaseCancelledTicketLabel">
                            Ticket cancelled. Contact <Link to="/contact" className="lockedTooltipRegisterLink">support</Link> for help.
                        </span>
                    ) : hasTicket ? (
                        <button
                            className="logInButton"
                            style={{ width: '100%' }}
                            onClick={(e) => { e.stopPropagation(); navigate(`/showcases/${showcaseId}/ticket/view`); }}
                        >
                            View Ticket
                        </button>
                    ) : isMember ? (
                        <button className="logInButton" onClick={(e) => { e.stopPropagation(); handleClaimMembershipTicket(); }}>
                            Confirm Ticket
                        </button>
                    ) : (
                        <button
                            className="logInButton"
                            style={{ width: '100%' }}
                            onClick={(e) => { e.stopPropagation(); navigate(`/showcases/${showcaseId}/ticket`); }}
                        >
                            Get Ticket
                        </button>
                    )}
                </div>
            </div>

            {/* ── Workshops section ── */}
            <Heading1 text="Workshops" />
            {!isPastShowcase && (
                <ArchiveViewToggle value={workshopView} onChange={changeWorkshopView} currentLabel="Upcoming" />
            )}

            {workshopView === "current" && currentWorkshop && (
                <>
                    <CurrentWorkshopHeading rsvpStatus={currentRsvpStatus} />
                    {renderWorkshopCard(currentWorkshop, Boolean(currentWorkshop.preview_available))}
                </>
            )}

            {workshopView === "current" && upcomingWorkshops.length > 0 && (
                <>
                    <Heading2 text="Upcoming" />
                    {upcomingWorkshops.map((workshop) => renderWorkshopCard(workshop, Boolean(workshop.preview_available)))}
                </>
            )}

            {workshopView === "current" && !currentWorkshop && upcomingWorkshops.length === 0 && !createFormSelected && (
                <Heading2 text="No upcoming workshops" />
            )}

            {workshopView === "archive" && pastWorkshops.length > 0 && (
                <>
                    {pastWorkshops.map((workshop) => renderWorkshopCard(workshop, Boolean(workshop.preview_available)))}
                </>
            )}

            {workshopView === "archive" && pastWorkshops.length === 0 && (
                <Heading2 text="No archived workshops" />
            )}

            {workshopView === "current" && isAdmin && <CreateButton handleClick={() => setCreateFormSelected(true)} />}

            {workshopView === "current" && createFormSelected && (
                <>
                    {currentStep === 0 && (
                        <>
                            <Heading2 text="Name it" />
                            <input
                                type="text"
                                name="workshopName"
                                value={workshopCreateForm.workshopName}
                                onChange={handleFieldChange}
                                className="textInput"
                                maxLength={60}
                                placeholder="e.g., Movement Lab: Breath & Balance"
                                autoFocus
                            />
                        </>
                    )}

                    {currentStep === 1 && (
                        <>
                            <Heading2 text="Describe it" />
                            <textarea
                                name="workshopDescription"
                                value={workshopCreateForm.workshopDescription}
                                onChange={handleFieldChange}
                                className="OpenResponse"
                                placeholder="What happens in this workshop? Who is it for?"
                                rows={5}
                            />
                        </>
                    )}

                    {currentStep === 2 && (
                        <>
                            <Heading2 text="When?" />
                            <MysqlDateInput mode="datetime" placeholder="Pick a date & time…"
                                value={workshopCreateForm.workshopTime}
                                onChange={handleDateChange}
                                className={workshopDateError ? "mysql-picker--error" : ""}
                            />
                            {workshopDateError && (
                                <p className="formInlineError">{workshopDateError}</p>
                            )}
                        </>
                    )}

                    {currentStep === 3 && (
                        <>
                            <Heading2 text="Where?" />
                            <input
                                type="text"
                                name="workshopLocation"
                                value={workshopCreateForm.workshopLocation}
                                onChange={handleFieldChange}
                                className="textInput"
                                maxLength={80}
                                placeholder="Studio / Venue / Address"
                            />
                        </>
                    )}

                    {currentStep === 4 && (
                        <>
                            <Heading2 text="Where does it happen?" />
                            <DropDown
                                reset={false}
                                onSelect={handleStyleSelect}
                                options={["Outdoors", "In Studio"]}
                            />
                        </>
                    )}

                    <div className="createWorkshopButtonContainer">
                        <button type="button" onClick={back} className="createButton" disabled={currentStep === 0}>
                            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <polyline points="12.75 2.75 5.25 9 12.75 15.25" stroke="black" fill="none" />
                            </svg>
                        </button>
                        {currentStep < 4 ? (
                            <button
                                type="button"
                                onClick={next}
                                className="createButton"
                                disabled={currentStep !== 2 && !isStepValid(currentStep)}
                            >
                                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <polyline points="5.25 2.75 12.75 9 5.25 15.25" stroke="black" fill="none" />
                                </svg>
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="createButton"
                                onClick={createWorkshop}
                                disabled={submitting || !isStepValid(4)}
                            >
                                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <polyline points="3.25 9.5 7.5 14.5 14.75 3.25" stroke="black" fill="none" />
                                </svg>
                            </button>
                        )}
                    </div>

                    <div style={{ marginTop: 24 }}>
                        <WorkshopCard
                            workshopName={workshopCreateForm.workshopName || "—"}
                            workshopDescription={workshopCreateForm.workshopDescription || "—"}
                            workshopDate={previewDate(workshopCreateForm.workshopTime)}
                            workshopLocation={workshopCreateForm.workshopLocation || "—"}
                        />
                    </div>
                </>
            )}

        </>
    );
}
