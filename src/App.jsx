import React, { useState, useEffect, useCallback } from 'react';
// scheduleData import removed, as we will fetch it dynamically

// Main App component
function App() {
  // State to hold the parsed schedule
  const [schedule, setSchedule] = useState([]);
  // State to hold the current scheduled phase object
  const [currentScheduledPhase, setCurrentScheduledPhase] = useState(null);
  // State to hold the next scheduled phase object
  const [nextScheduledPhase, setNextScheduledPhase] = useState(null);
  // State to hold the time remaining until the next event (either end of current phase or start of next phase)
  const [timeRemaining, setTimeRemaining] = useState(0);
  // State to hold any error messages (e.g., from JSON parsing or file not found)
  const [error, setError] = useState('');

  // States for time simulation feature
  const [showTimePicker, setShowTimePicker] = useState(false); // Controls visibility of the time simulation picker
  const [selectedDateTime, setSelectedDateTime] = useState(''); // Holds the value of the datetime-local input
  const [simulatedTime, setSimulatedTime] = useState(null); // Stores the actively simulated Date object

  // States for ad-hoc phase feature
  const [showAdHocPicker, setShowAdHocPicker] = useState(false); // Controls visibility of the ad-hoc phase picker
  const [adHocPhaseNameInput, setAdHocPhaseNameInput] = useState(''); // Input for ad-hoc phase name
  const [adHocDurationInput, setAdHocDurationInput] = useState(''); // Input for ad-hoc duration in minutes
  const [adHocActivePhase, setAdHocActivePhase] = useState(null); // Stores the active ad-hoc phase object { name, endTime }

  // State to control visibility of the schedule input area
  const [isEditingSchedule, setIsEditingSchedule] = useState(false); // Default to false, will be set true if schedule.json is empty/not found
  // State to hold the raw JSON input for the textarea (used when editing)
  const [jsonInput, setJsonInput] = useState('');

  // New state for current military time display
  const [currentMilitaryTime, setCurrentMilitaryTime] = useState('');

  // Helper function to format seconds into HH:MM:SS or MM:SS
  const formatTime = (seconds) => {
    if (seconds < 0) return "00:00:00"; // Should not happen with correct logic

    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (seconds < 3600) { // If less than an hour, show only MM:SS
      return [minutes, secs]
        .map(v => v < 10 ? '0' + v : v)
        .join(':');
    } else { // Otherwise, show HH:MM:SS
      const hours = Math.floor(seconds / 3600);
      return [hours, minutes, secs]
        .map(v => v < 10 ? '0' + v : v)
        .join(':');
    }
  };

  // Helper function to get day name from day index
  const getDayName = (dayIndex) => {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[dayIndex];
  };

  // Function to calculate the current phase, next phase, and time remaining
  const calculatePhaseAndTime = useCallback(() => {
    if (schedule.length === 0) {
      setCurrentScheduledPhase(null);
      setNextScheduledPhase(null);
      setTimeRemaining(0);
      return;
    }

    // Determine the current "now" based on simulation or real time
    const now = simulatedTime || new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentSecond = now.getSeconds(); // Get seconds
    const currentTimeInMinutes = currentHour * 60 + currentMinute;
    const currentDayName = getDayName(now.getDay());

    // Update current military time display to include seconds
    setCurrentMilitaryTime(`${currentHour.toString().padStart(2, '0')}:${currentMinute.toString().padStart(2, '0')}:${currentSecond.toString().padStart(2, '0')}`);


    let foundScheduledCurrentPhase = null;
    let foundScheduledNextPhase = null;
    let timeUntilNextScheduledEvent = 0; // Time until end of scheduled current, or start of next scheduled

    // --- ALWAYS calculate the normal scheduled phases based on 'now' ---
    const dailySchedule = schedule
      .filter(phase => phase.dayOfWeek === currentDayName)
      .sort((a, b) => {
        const [ah, am] = a.timeBegin.split(':').map(Number);
        const [bh, bm] = b.timeBegin.split(':').map(Number);
        return (ah * 60 + am) - (bh * 60 + bm);
      });

    // Find the *scheduled* active phase
    for (let i = 0; i < dailySchedule.length; i++) {
      const phase = dailySchedule[i];
      const [beginHour, beginMinute] = phase.timeBegin.split(':').map(Number);
      const [endHour, endMinute] = phase.timeEnd.split(':').map(Number);
      const phaseBeginTimeInMinutes = beginHour * 60 + beginMinute;
      const phaseEndTimeInMinutes = endHour * 60 + endMinute;

      if (currentTimeInMinutes >= phaseBeginTimeInMinutes && currentTimeInMinutes < phaseEndTimeInMinutes) {
        foundScheduledCurrentPhase = phase;
        // The time until the end of this scheduled phase
        const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMinute, 0);
        timeUntilNextScheduledEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));

        // The *scheduled* next phase is the one immediately following this in the daily schedule
        if (i + 1 < dailySchedule.length) {
          foundScheduledNextPhase = dailySchedule[i + 1];
        } else {
          // If this is the last phase of the day, find the first of the next scheduled day
          let nextDayIndex = (now.getDay() + 1) % 7;
          let daysChecked = 0;
          let tempNextDaySchedule = [];
          while (tempNextDaySchedule.length === 0 && daysChecked < 7) {
            tempNextDaySchedule = schedule.filter(p => p.dayOfWeek === getDayName(nextDayIndex))
                                          .sort((a, b) => {
                                            const [ah, am] = a.timeBegin.split(':').map(Number);
                                            const [bh, bm] = b.timeBegin.split(':').map(Number);
                                            return (ah * 60 + am) - (bh * 60 + bm);
                                          });
            if (tempNextDaySchedule.length === 0) {
              nextDayIndex = (nextDayIndex + 1) % 7;
              daysChecked++;
            }
          }
          foundScheduledNextPhase = tempNextDaySchedule.length > 0 ? tempNextDaySchedule[0] : null;
        }
        break; // Found scheduled active phase, exit loop
      }
    }

    // If no scheduled active phase found (we are in an "off" period within the schedule)
    if (!foundScheduledCurrentPhase) {
      let nextPhaseToday = null;
      for (const phase of dailySchedule) {
        const [beginHour, beginMinute] = phase.timeBegin.split(':').map(Number);
        const phaseBeginTimeInMinutes = beginHour * 60 + beginMinute;
        if (currentTimeInMinutes < phaseBeginTimeInMinutes) {
          nextPhaseToday = phase;
          break;
        }
      }

      if (nextPhaseToday) {
        foundScheduledNextPhase = nextPhaseToday;
        const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(),
                                       nextPhaseToday.timeBegin.split(':')[0],
                                       nextPhaseToday.timeBegin.split(':')[1], 0);
        timeUntilNextScheduledEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));
      } else {
        // No more phases today, find the first phase of the next scheduled day
        let nextDayIndex = (now.getDay() + 1) % 7;
        let daysChecked = 0;
        let tempNextDaySchedule = [];
        while (tempNextDaySchedule.length === 0 && daysChecked < 7) {
          tempNextDaySchedule = schedule.filter(p => p.dayOfWeek === getDayName(nextDayIndex))
                                        .sort((a, b) => {
                                          const [ah, am] = a.timeBegin.split(':').map(Number);
                                          const [bh, bm] = b.timeBegin.split(':').map(Number);
                                          return (ah * 60 + am) - (bh * 60 + bm);
                                        });
          if (tempNextDaySchedule.length === 0) {
            nextDayIndex = (nextDayIndex + 1) % 7;
            daysChecked++;
          }
        }

        if (tempNextDaySchedule.length > 0) {
          foundScheduledNextPhase = tempNextDaySchedule[0];
          const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(),
                                         foundScheduledNextPhase.timeBegin.split(':')[0],
                                         foundScheduledNextPhase.timeBegin.split(':')[1], 0);
          nextEventTime.setDate(nextEventTime.getDate() + (nextDayIndex - now.getDay() + 7) % 7);
          if (nextEventTime.getTime() < now.getTime()) { // Handle case where next day is actually next week
             nextEventTime.setDate(nextEventTime.getDate() + 7);
          }
          timeUntilNextScheduledEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));
        } else {
          // No schedule found for any upcoming day at all
          foundScheduledNextPhase = null;
          timeUntilNextScheduledEvent = 0;
        }
      }
    }

    // Set the main states for scheduled phases
    setCurrentScheduledPhase(foundScheduledCurrentPhase);
    setNextScheduledPhase(foundScheduledNextPhase);

    // Determine the timeRemaining for the *display* based on ad-hoc or scheduled
    if (adHocActivePhase && now.getTime() < adHocActivePhase.endTime.getTime()) {
      setTimeRemaining(Math.max(0, Math.floor((adHocActivePhase.endTime.getTime() - now.getTime()) / 1000)));
    } else {
      // If ad-hoc just expired, clear it
      if (adHocActivePhase && now.getTime() >= adHocActivePhase.endTime.getTime()) {
          setAdHocActivePhase(null);
      }
      setTimeRemaining(timeUntilNextScheduledEvent); // This will be 0 if no scheduled phase is active
    }
  }, [schedule, simulatedTime, adHocActivePhase]); // Dependencies remain the same

  // Effect hook for the timer countdown
  useEffect(() => {
    // Set up an interval to update the time remaining every second
    const timer = setInterval(() => {
      // Always update the current military time display, regardless of simulation
      const now = simulatedTime || new Date();
      // Update current military time display to include seconds
      setCurrentMilitaryTime(`${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`);

      // Only decrement the timeRemaining if an ad-hoc phase is active or if we are tracking a scheduled phase's remaining time
      if (adHocActivePhase || (currentScheduledPhase && !adHocActivePhase)) { // Only decrement if there's a current phase (scheduled or ad-hoc)
        setTimeRemaining(prevTime => {
          if (prevTime <= 1) {
            calculatePhaseAndTime(); // Recalculate when time runs out
            return 0;
          }
          return prevTime - 1;
        });
      }
    }, 1000); // Update every 1 second

    // Clear the interval when the component unmounts or dependencies change
    return () => clearInterval(timer);
  }, [calculatePhaseAndTime, simulatedTime, timeRemaining, adHocActivePhase, currentScheduledPhase]); // Added adHocActivePhase and currentScheduledPhase

  // Function to load and validate schedule data (from file or manual input)
  const loadAndValidateSchedule = useCallback((dataToToParse, isFromFile = false) => {
    try {
      const parsed = JSON.parse(dataToToParse);
      if (!Array.isArray(parsed)) {
        throw new Error("Schedule data must be an array.");
      }
      const validDays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const validatedSchedule = parsed.map(item => {
        if (typeof item.phaseName !== 'string' || !item.phaseName.trim()) {
          throw new Error("Each phase must have a non-empty 'phaseName' string.");
        }
        if (typeof item.timeBegin !== 'string' || !/^\d{2}:\d{2}$/.test(item.timeBegin)) {
          throw new Error("Each phase must have a 'timeBegin' in 'HH:MM' format.");
        }
        if (typeof item.timeEnd !== 'string' || !/^\d{2}:\d{2}$/.test(item.timeEnd)) {
          throw new Error("Each phase must have a 'timeEnd' in 'HH:MM' format.");
        }

        const [beginHour, beginMinute] = item.timeBegin.split(':').map(Number);
        const [endHour, endMinute] = item.timeEnd.split(':').map(Number);

        if (beginHour < 0 || beginHour > 23 || beginMinute < 0 || beginMinute > 59 ||
            endHour < 0 || endHour > 23 || endMinute < 0 || endMinute > 59) {
          throw new Error("Time must be a valid HH:MM (24-hour) format.");
        }
        // Ensure timeEnd is after timeBegin for phases on the same day
        if ((endHour * 60 + endMinute) <= (beginHour * 60 + beginMinute)) {
            throw new Error(`'timeEnd' (${item.timeEnd}) must be after 'timeBegin' (${item.timeBegin}) for phase '${item.phaseName}'.`);
        }

        if (typeof item.dayOfWeek !== 'string' || !validDays.includes(item.dayOfWeek)) {
          throw new Error(`Each phase must have a valid 'dayOfWeek' (e.g., "Monday"). Invalid: ${item.dayOfWeek}`);
        }
        return { phaseName: item.phaseName.trim(), timeBegin: item.timeBegin, timeEnd: item.timeEnd, dayOfWeek: item.dayOfWeek };
      });

      setSchedule(validatedSchedule);
      setError(''); // Clear any previous errors
      // If loaded from file, show editor only if schedule is empty
      // If loaded manually, hide editor if schedule is valid and not empty
      setIsEditingSchedule(isFromFile ? validatedSchedule.length === 0 : false);
    } catch (e) {
      setError(`Error parsing schedule: ${e.message}`);
      setSchedule([]); // Clear schedule on error
      setCurrentScheduledPhase(null);
      setNextScheduledPhase(null);
      setTimeRemaining(0);
      setIsEditingSchedule(true); // Always show editor on parsing error
    }
  }, []);

  // Effect hook to load schedule from file on component mount
  useEffect(() => {
    const fetchScheduleFile = async () => {
      try {
        const response = await fetch('./schedule.json');
        if (!response.ok) {
          // If file not found (e.g., 404), or other HTTP error, show editor
          setError("Could not load schedule. Please paste your schedule here."); // Simplified message
          setSchedule([]);
          setIsEditingSchedule(true); // Show editor
          // Pre-fill textarea with example data if file not found
          setJsonInput(''); // Set to empty string
          return;
        }
        const data = await response.json();
        setJsonInput(JSON.stringify(data, null, 2)); // Set textarea content
        loadAndValidateSchedule(JSON.stringify(data), true); // Attempt to load and validate from file
      } catch (e) {
        // Catch network errors or issues with response.json()
        setError("Could not load schedule. Please paste your schedule here."); // Simplified message for any fetch/parse error
        setSchedule([]);
        setIsEditingSchedule(true); // Show editor on fetch error
        setJsonInput(''); // Set to empty string
      }
    };

    fetchScheduleFile();
  }, [loadAndValidateSchedule]); // Dependency on loadAndValidateSchedule useCallback

  // Effect hook to initialize phase and time when schedule loads or changes (after file fetch)
  useEffect(() => {
    calculatePhaseAndTime();
  }, [schedule, calculatePhaseAndTime]); // Re-run when schedule or the calculation function changes

  // Handle manual loading from the textarea
  const handleManualLoadSchedule = () => {
    loadAndValidateSchedule(jsonInput, false); // Not from file, so isFromFile is false
  };

  // Function to generate a sample schedule
  const generateSampleSchedule = () => {
    const sample = [
      { "dayOfWeek": "Monday", "phaseName": "Morning Work Block", "timeBegin": "09:00", "timeEnd": "12:00" },
      { "dayOfWeek": "Monday", "phaseName": "Lunch Break", "timeBegin": "12:00", "timeEnd": "13:00" },
      { "dayOfWeek": "Monday", "phaseName": "Afternoon Work Block", "timeBegin": "13:00", "timeEnd": "16:00" },
      { "dayOfWeek": "Monday", "phaseName": "Daily Wrap-up", "timeBegin": "16:00", "timeEnd": "17:00" },
      { "dayOfWeek": "Tuesday", "phaseName": "Morning Work Block", "timeBegin": "09:00", "timeEnd": "12:00" },
      { "dayOfWeek": "Tuesday", "phaseName": "Lunch Break", "timeBegin": "12:00", "timeEnd": "13:00" },
      { "dayOfWeek": "Tuesday", "phaseName": "Afternoon Work Block", "timeBegin": "13:00", "timeEnd": "16:00" },
      { "dayOfWeek": "Tuesday", "phaseName": "Team Sync", "timeBegin": "16:00", "timeEnd": "17:00" },
      { "dayOfWeek": "Wednesday", "phaseName": "Morning Work Block", "timeBegin": "09:00", "timeEnd": "12:00" },
      { "dayOfWeek": "Wednesday", "phaseName": "Lunch Break", "timeBegin": "12:00", "timeEnd": "13:00" },
      { "dayOfWeek": "Wednesday", "phaseName": "Afternoon Work Block", "timeBegin": "13:00", "timeEnd": "16:00" },
      { "dayOfWeek": "Wednesday", "phaseName": "Mid-week Review", "timeBegin": "16:00", "timeEnd": "17:00" },
      { "dayOfWeek": "Thursday", "phaseName": "Morning Work Block", "timeBegin": "09:00", "timeEnd": "12:00" },
      { "dayOfWeek": "Thursday", "phaseName": "Lunch Break", "timeBegin": "12:00", "timeEnd": "13:00" },
      { "dayOfWeek": "Thursday", "phaseName": "Afternoon Work Block", "timeBegin": "13:00", "timeEnd": "16:00" },
      { "dayOfWeek": "Thursday", "phaseName": "Client Meeting", "timeBegin": "16:00", "timeEnd": "17:00" },
      { "dayOfWeek": "Friday", "phaseName": "Morning Work Block", "timeBegin": "09:00", "timeEnd": "12:00" },
      { "dayOfWeek": "Friday", "phaseName": "Lunch Break", "timeBegin": "12:00", "timeEnd": "13:00" },
      { "dayOfWeek": "Friday", "phaseName": "Afternoon Work Block", "timeBegin": "13:00", "timeEnd": "16:00" },
      { "dayOfWeek": "Friday", "phaseName": "Weekly Retrospective", "timeBegin": "16:00", "timeEnd": "17:00" }
    ];
    const sampleJsonString = JSON.stringify(sample, null, 2);
    setJsonInput(sampleJsonString); // Populate the textarea
    // Removed: loadAndValidateSchedule(sampleJsonString, false); // No longer auto-loads
  };

  // Handle setting simulated time
  const handleSetSimulatedTime = () => {
    if (selectedDateTime) {
      const newSimulatedTime = new Date(selectedDateTime);
      if (!isNaN(newSimulatedTime.getTime())) { // Check for valid date
        setSimulatedTime(newSimulatedTime);
        setShowTimePicker(false); // Hide picker after setting
        setError(''); // Clear any previous error messages
        // Force recalculation based on new simulated time
        calculatePhaseAndTime();
      } else {
        setError("Invalid date/time selected. Please use a valid format.");
      }
    } else {
      setError("Please select a date and time.");
    }
  };

  // Handle clearing simulated time
  const handleClearSimulatedTime = () => {
    setSimulatedTime(null);
    setShowTimePicker(false); // Hide picker after clearing
    setError(''); // Clear any previous error messages
    // Force recalculation based on real time
    calculatePhaseAndTime();
  };

  // Handle setting ad-hoc phase
  const handleSetAdHocPhase = () => {
    const name = adHocPhaseNameInput.trim();
    const duration = parseInt(adHocDurationInput, 10);

    if (!name) {
      setError("Ad-hoc phase name cannot be empty.");
      return;
    }
    if (isNaN(duration) || duration <= 0) {
      setError("Ad-hoc duration must be a positive number of minutes.");
      return;
    }

    const now = simulatedTime || new Date();
    const endTime = new Date(now.getTime() + duration * 60 * 1000); // Add duration minutes to current time

    setAdHocActivePhase({
      name: name,
      startTime: now,
      endTime: endTime
    });
    setShowAdHocPicker(false); // Hide picker after setting
    setError(''); // Clear any previous error messages
    setAdHocPhaseNameInput(''); // Clear input fields
    setAdHocDurationInput('');
    calculatePhaseAndTime(); // Force recalculation
  };

  // Handle clearing ad-hoc phase
  const handleClearAdHocPhase = () => {
    setAdHocActivePhase(null);
    setShowAdHocPicker(false); // Hide picker after clearing
    setError(''); // Clear any previous error messages
    calculatePhaseAndTime(); // Force recalculation
  };

  // Handle going back to the load screen
  const handleBackToLoadScreen = () => {
    setSchedule([]); // Clear the current schedule
    setCurrentScheduledPhase(null);
    setNextScheduledPhase(null);
    setTimeRemaining(0);
    setAdHocActivePhase(null); // Clear any active ad-hoc phase
    setSimulatedTime(null); // Clear any simulated time
    setSelectedDateTime(''); // Clear selected datetime
    setJsonInput(''); // Clear the JSON input textarea
    setError(''); // Clear any errors
    setIsEditingSchedule(true); // Show the schedule editing screen
  };


  // Determine the display name and time for the CURRENT SCHEDULED Phase
  const displayCurrentScheduledPhaseName = currentScheduledPhase ? currentScheduledPhase.phaseName : 'Off';
  const displayCurrentScheduledPhaseTime = currentScheduledPhase ? `${currentScheduledPhase.timeBegin} - ${currentScheduledPhase.timeEnd}` : '';

  // Determine the font size class for the current scheduled phase
  const currentScheduledPhaseFontSizeClass = adHocActivePhase
    ? 'text-2xl sm:text-3xl md:text-4xl' // Smaller when ad-hoc is active
    : 'text-4xl sm:text-5xl md:text-6xl'; // Original larger size


  // Determine the display for the NEXT SCHEDULED phase, including label and name
  let nextPhaseDisplayContent;
  if (nextScheduledPhase) {
    const now = simulatedTime || new Date(); // Use simulated time for display label logic too
    const currentDayName = getDayName(now.getDay());
    const label = nextScheduledPhase.dayOfWeek !== currentDayName ? 'Tomorrow:' : 'Next:';
    nextPhaseDisplayContent = (
      <>
        <span className="text-xl sm:text-2xl md:text-3xl font-bold text-purple-300">
          {label} <span className="text-base sm:text-lg md:text-xl text-gray-400">{`${nextScheduledPhase.timeBegin} - ${nextScheduledPhase.timeEnd}`}</span>
        </span>
        <span className="block text-2xl sm:text-3xl md:text-4xl font-bold text-purple-300 mt-1">
          {nextScheduledPhase.phaseName}
        </span>
      </>
    );
  } else {
    nextPhaseDisplayContent = (
      <span className="text-2xl sm:text-3xl md:text-4xl font-bold text-purple-300">
        End of Schedule
      </span>
    );
  }


  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800 text-white font-inter flex flex-col items-center justify-center p-4 sm:p-6 md:p-8 relative"> {/* Added relative for absolute positioning */}
      {/* Tailwind CSS custom animation keyframes */}
      <style>
        {`
        @keyframes fade-pulse {
          0% { opacity: 0.5; }
          50% { opacity: 1; }
          100% { opacity: 0.5; }
        }
        .animate-fade-pulse {
          animation: fade-pulse 2s infinite alternate;
        }
        `}
      </style>

      {/* Top-left button container (for Back to Load Screen) */}
      {!isEditingSchedule && ( // Only show if a schedule is loaded
        <div className="absolute top-4 left-4 z-10">
          <button
            onClick={handleBackToLoadScreen}
            className="p-3 bg-gray-700 rounded-full shadow-lg hover:bg-gray-600 transition-colors duration-200"
            title="Load New Schedule"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              className="w-6 h-6 text-white"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
            </svg>
          </button>
        </div>
      )}

      {/* Top-right buttons container */}
      {!isEditingSchedule && ( // Only show these buttons if a schedule is loaded
        <div className="absolute top-4 right-4 flex space-x-2 z-10">
          {/* Ad-Hoc Phase Button */}
          <button
            onClick={() => setShowAdHocPicker(!showAdHocPicker)}
            className="p-3 bg-gray-700 rounded-full shadow-lg hover:bg-gray-600 transition-colors duration-200"
            title="Set Ad-Hoc Phase"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              className="w-6 h-6 text-white"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5L10.5 2.25 12 10.5h8.25L10.5 23.25 12 15h-8.25Z" />
            </svg>
          </button>

          {/* Clock Icon for Time Simulation */}
          <button
            onClick={() => setShowTimePicker(!showTimePicker)}
            className="p-3 bg-gray-700 rounded-full shadow-lg hover:bg-gray-600 transition-colors duration-200"
            title="Simulate Time"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={2}
              stroke="currentColor"
              className="w-6 h-6 text-white"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              />
            </svg>
          </button>
        </div>
      )}


      {/* Time Simulation Picker Overlay */}
      {showTimePicker && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-20">
          <div className="bg-gray-800 p-8 rounded-2xl shadow-2xl border border-gray-700 w-full max-w-sm text-center">
            <h3 className="text-2xl font-bold mb-6 text-blue-300">Simulate Time</h3>
            <input
              type="datetime-local"
              value={selectedDateTime}
              onChange={(e) => setSelectedDateTime(e.target.value)}
              className="w-full p-3 mb-4 bg-gray-900 text-gray-200 rounded-lg border border-gray-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <div className="flex flex-col space-y-3">
              <button
                onClick={handleSetSimulatedTime}
                className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
              >
                Set Simulated Time
              </button>
              <button
                onClick={handleClearSimulatedTime}
                className="w-full px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
              >
                Clear Simulation
              </button>
              <button
                onClick={() => setShowTimePicker(false)}
                className="w-full px-6 py-3 bg-gray-600 hover:bg-gray-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
              >
                Close
              </button>
            </div>
            {error && (
              <p className="text-red-400 mt-4 text-sm sm:text-base">
                Error: {error}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Ad-Hoc Phase Picker Overlay */}
      {showAdHocPicker && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-20">
          <div className="bg-gray-800 p-8 rounded-2xl shadow-2xl border border-gray-700 w-full max-w-sm text-center">
            <h3 className="text-2xl font-bold mb-6 text-blue-300">Set Ad-Hoc Phase</h3>
            <input
              type="text"
              placeholder="Phase Name (e.g., Quick Call)"
              value={adHocPhaseNameInput}
              onChange={(e) => setAdHocPhaseNameInput(e.target.value)}
              className="w-full p-3 mb-4 bg-gray-900 text-gray-200 rounded-lg border border-gray-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <input
              type="number"
              placeholder="Duration in minutes (e.g., 30)"
              value={adHocDurationInput}
              onChange={(e) => setAdHocDurationInput(e.target.value)}
              className="w-full p-3 mb-4 bg-gray-900 text-gray-200 rounded-lg border border-gray-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
            <div className="flex flex-col space-y-3">
              <button
                onClick={handleSetAdHocPhase}
                className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
              >
                Start Ad-Hoc Phase
              </button>
              <button
                onClick={handleClearAdHocPhase}
                className="w-full px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
              >
                Clear Ad-Hoc Phase
              </button>
              <button
                onClick={() => setShowAdHocPicker(false)}
                className="w-full px-6 py-3 bg-gray-600 hover:bg-gray-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
              >
                Close
              </button>
            </div>
            {error && (
              <p className="text-red-400 mt-4 text-sm sm:text-base">
                Error: {error}
              </p>
            )}
          </div>
        </div>
      )}


      <div className="bg-gray-800 p-6 sm:p-8 md:p-10 rounded-2xl shadow-2xl w-full max-w-xl text-center border border-gray-700">
        {/* Schedule Input Area - Conditionally rendered */}
        {isEditingSchedule && (
          <div className="mb-8 p-4 bg-gray-700 rounded-xl border border-gray-600">
            <h2 className="text-xl sm:text-2xl font-bold mb-4 text-blue-300">
              Please paste your schedule here. {/* Updated heading */}
            </h2>
            <textarea
              className="w-full h-48 p-4 mb-4 bg-gray-900 text-gray-200 rounded-lg border border-gray-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-y"
              placeholder='Paste your JSON schedule here, e.g.:
[
  { "dayOfWeek": "Monday", "phaseName": "Morning Routine", "timeBegin": "08:00", "timeEnd": "09:00" },
  { "dayOfWeek": "Monday", "phaseName": "Work Block 1", "timeBegin": "09:30", "timeEnd": "12:00" }
]'
              value={jsonInput} // This will now be empty by default due to setJsonInput('')
              onChange={(e) => setJsonInput(e.target.value)}
            ></textarea>
            <button
              onClick={handleManualLoadSchedule}
              className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
            >
              Load Schedule
            </button>
            <button
              onClick={generateSampleSchedule}
              className="w-full px-6 py-3 mt-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-md transition-all duration-300 ease-in-out transform hover:scale-105"
            >
              Generate Sample Schedule
            </button>
          </div>
        )}

        {/* Display Area */}
        {!isEditingSchedule && schedule.length > 0 ? (
          <div className="space-y-6">
            {/* Current Military Time - Moved and left-aligned */}
            <div className="p-3 bg-gray-700 rounded-lg border border-gray-600 w-fit mr-auto"> {/* Changed mx-auto to mr-auto for left alignment */}
              <p className="text-xl sm:text-2xl font-mono text-gray-400">
                {currentMilitaryTime}
              </p>
            </div>

            {/* Ad-Hoc Phase Name & Countdown Timer (Conditionally rendered) */}
            {adHocActivePhase && ( // Only show if ad-hoc phase is active
              <div className="p-4 bg-gray-700 rounded-xl border border-gray-600">
                <p className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-teal-400">
                  {adHocActivePhase.name}
                </p>
                {/* Apply the animation class here */}
                <p className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-teal-400 mt-2 animate-fade-pulse">
                  {formatTime(timeRemaining)}
                </p>
              </div>
            )}

            {/* Current Scheduled Phase */}
            <div className="p-4 bg-gray-700 rounded-xl border border-gray-600">
              <p className={`font-extrabold text-yellow-300 ${currentScheduledPhaseFontSizeClass}`}>
                {displayCurrentScheduledPhaseName}
              </p>
              {displayCurrentScheduledPhaseTime && (
                <p className="text-xl sm:text-2xl md:text-3xl text-gray-400 mt-1">
                  {displayCurrentScheduledPhaseTime}
                </p>
              )}
            </div>

            {/* Next Scheduled Phase */}
            <div className="p-4 bg-gray-700 rounded-xl border border-gray-600">
              {nextPhaseDisplayContent}
            </div>
          </div>
        ) : (
          !isEditingSchedule && (
            <p className="text-lg sm:text-xl text-gray-400">
              No active schedule. Please provide one via the editor.
            </p>
          )
        )}
      </div>
    </div>
  );
}

export default App;
