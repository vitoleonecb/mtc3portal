import React, { useState } from "react";
import axios from "axios";

import { MysqlDateInput } from "../DateInput.jsx";
import { DateTime } from "luxon";

import { Heading2 } from "../Headings.jsx";
import { NextButton, YesNoButton } from "../Buttons.jsx";

function isRealDateValue(value) {
    if (typeof value !== "string") return false;
    const date = DateTime.fromFormat(value.trim(), "yyyy-MM-dd HH:mm:ss", { zone: "UTC" });
    return date.isValid && date.year >= 1000;
}

export function WorkshopCreateForm() {

    const steps = [
        { key: 'workshopName', label: 'What\'s the name of the Workshop?' },
        { key: 'workshopDescription', label: 'What are we doing?' },
        { key: 'workshopDate', label: 'When?' },
        { key: 'workshopLocation', label: 'Where?' },
        { key: 'workshopPublic', label: 'Is it happening outdoors in public?' }
    ];

    const [stepIndex, setStepIndex] = useState(0);
    const [workshopForm, setWorkshopForm] = useState({
        workshopName: '',
        workshopDescription: '',
        workshopDate: '',
        workshopLocation: '',
        workshopPublic: 0
    });

    const [submitted, setSubmitted] = useState(false);
    const [formError, setFormError] = useState("");

    const isCurrentStepValid = () => {
        const step = steps[stepIndex];
        const value = workshopForm[step.key];

        if (step.key === "workshopDate") return isRealDateValue(value);
        if (step.key === "workshopPublic") return true;
        return String(value ?? "").trim().length > 0;
    };

    const handleSubmit = async (workshopPublic = workshopForm.workshopPublic) => {
        if (!isRealDateValue(workshopForm.workshopDate)) {
            setFormError("Choose a real workshop date and time before creating the workshop.");
            setStepIndex(2);
            return;
        }

        try {
            setFormError("");
            const accessToken = localStorage.getItem('accessToken');

            console.log(accessToken);

            console.log(workshopForm);
            
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/workshops`,
            { 
                workshop_name: workshopForm['workshopName'], 
                workshop_description: workshopForm['workshopDescription'], 
                workshop_location: workshopForm['workshopLocation'], 
                workshop_date: workshopForm['workshopDate'],
                workshop_public: workshopPublic
            },
            { headers: {'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}`} }
            );
            console.log(response.data);
            setSubmitted(true);
        } catch (error) {
            setFormError(error?.response?.data?.error || "Workshop could not be created.");
            console.log(`Internal Server Error ${error}`)
        }
    }

    const handleNext = () => {
        if (!isCurrentStepValid()) {
            setFormError(steps[stepIndex].key === "workshopDate"
                ? "Choose a real workshop date and time before continuing."
                : "Complete this step before continuing."
            );
            return;
        }
        setFormError("");
        if (stepIndex < steps.length - 1) {
            setStepIndex(stepIndex + 1);
        } else {
            handleSubmit();
            console.log(`Workshop Created: ${workshopForm['workshopName']}`);
        }
    }
    const handleChange = (event) => {
        if (formError) setFormError("");
        setWorkshopForm({...workshopForm, [steps[stepIndex].key]: event.target.value})
    }

    const handleYesClick = () => {
        setWorkshopForm({...workshopForm, [steps[stepIndex].key]: 1});
        handleSubmit(1);
    }

    const isPublicKey = steps[stepIndex].key === 'workshopPublic';
    
    if (submitted) {
        return (
            <div className="workshopcreatecomplete">
                <Heading2 text={`Workshop: "${workshopForm['workshopName']}" has been created!`} />
            </div>
        )
    }
    
    return (
        <>

            <Heading2 text={steps[stepIndex].label}/>
            {formError && <p className="registrationError">{formError}</p>}
    
            {
                isPublicKey ? (
                    <YesNoButton onClickYes={handleYesClick} onClickNo={() => handleSubmit(0)}/>
                ) : (
                    <>
                        {steps[stepIndex].key === "workshopDate" ? (
                            <MysqlDateInput
                                mode="datetime"
                                placeholder="Pick a date & time…"
                                value={workshopForm.workshopDate}
                                onChange={(value) => {
                                    setFormError("");
                                    setWorkshopForm(prev => ({ ...prev, workshopDate: value }));
                                }}
                                className={formError ? "mysql-picker--error" : ""}
                            />
                        ) : (
                            <input
                                onChange={handleChange}
                                value={workshopForm[steps[stepIndex].key]}
                                type="text"
                                onKeyDown={(event) => event.key === "Enter" && handleNext()}
                                className="textInput" />
                        )}
            
                        <NextButton onClick={handleNext} />
                    </>
                )
            }
        </>
    );
}
