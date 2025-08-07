import React, { useState, useEffect, useCallback } from 'react';

// Main App component
function App() {
  // State to hold the parsed schedule
  const [schedule, setSchedule] = useState([]);
  // State to hold the current scheduled phase object
  const [currentScheduledPhase, setCurrentScheduledPhase] = useState(null);
  // State to hold the next scheduled phase object
  const [nextScheduledPhase, setNextScheduledPhase] = useState(null);
  // State to hold the time remaining until the next event
  const [timeRemaining, setTimeRemaining] = useState(0);
  // State to hold any error messages
  const [error, setError] = useState('');

  // States for time simulation feature
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [selectedDateTime, setSelectedDateTime] = useState('');
  const [simulatedTime, setSimulatedTime] = useState(null);

  // States for ad-hoc phase feature
  const [showAdHocPicker, setShowAdHocPicker] = useState(false);
  const [adHocPhaseNameInput, setAdHocPhaseNameInput] = useState('');
  const [adHocDurationInput, setAdHocDurationInput] = useState('');
  const [adHocActivePhase, setAdHocActivePhase] = useState(null);

  // State to control visibility of the schedule input area
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);
  // State to hold the raw JSON input for the textarea
  const [jsonInput, setJsonInput] = useState('');

  // New state for current military time display
  const [currentMilitaryTime, setCurrentMilitaryTime] = useState('');

  // Helper function to format seconds into HH:MM:SS or MM:SS
  const formatTime = (seconds) => {
    if (seconds < 0) return "00:00:00";

    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (seconds < 3600) {
      return [minutes, secs]
        .map(v => v < 10 ? '0' + v : v)
        .join(':');
    } else {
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

    const now = simulatedTime || new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentSecond = now.getSeconds();
    const currentTimeInMinutes = currentHour * 60 + currentMinute;
    const currentDayName = getDayName(now.getDay());

    setCurrentMilitaryTime(`${currentHour.toString().padStart(2, '0')}:${currentMinute.toString().padStart(2, '0')}:${currentSecond.toString().padStart(2, '0')}`);

    let foundScheduledCurrentPhase = null;
    let foundScheduledNextPhase = null;
    let timeUntilNextScheduledEvent = 0;

    const dailySchedule = schedule
      .filter(phase => phase.dayOfWeek === currentDayName)
      .sort((a, b) => {
        const [ah, am] = a.timeBegin.split(':').map(Number);
        const [bh, bm] = b.timeBegin.split(':').map(Number);
        return (ah * 60 + am) - (bh * 60 + bm);
      });

    for (let i = 0; i < dailySchedule.length; i++) {
      const phase = dailySchedule[i];
      const [beginHour, beginMinute] = phase.timeBegin.split(':').map(Number);
      const [endHour, endMinute] = phase.timeEnd.split(':').map(Number);
      const phaseBeginTimeInMinutes = beginHour * 60 + beginMinute;
      const phaseEndTimeInMinutes = endHour * 60 + endMinute;

      if (currentTimeInMinutes >= phaseBeginTimeInMinutes && currentTimeInMinutes < phaseEndTimeInMinutes) {
        foundScheduledCurrentPhase = phase;
        const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMinute, 0);
        timeUntilNextScheduledEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));

        if (i + 1 < dailySchedule.length) {
          foundScheduledNextPhase = dailySchedule[i + 1];
        } else {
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
        break;
      }
    }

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
          if (nextEventTime.getTime() < now.getTime()) {
             nextEventTime.setDate(nextEventTime.getDate() + 7);
          }
          timeUntilNextScheduledEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));
        } else {
          foundScheduledNextPhase = null;
          timeUntilNextScheduledEvent = 0;
        }
      }
    }

    setCurrentScheduledPhase(foundScheduledCurrentPhase);
    setNextScheduledPhase(foundScheduledNextPhase);

    if (adHocActivePhase && now.getTime() < adHocActivePhase.endTime.getTime()) {
      setTimeRemaining(Math.max(0, Math.floor((adHocActivePhase.endTime.getTime() - now.getTime()) / 1000)));
    } else {
      if (adHocActivePhase && now.getTime() >= adHocActivePhase.endTime.getTime()) {
          setAdHocActivePhase(null);
      }
      setTimeRemaining(timeUntilNextScheduledEvent);
    }
  }, [schedule, simulatedTime, adHocActivePhase]);

  // Main effect hook to handle all periodic updates and initial load
  useEffect(() => {
    // Initial calculation on component mount or state change
    calculatePhaseAndTime();

    // Set up a timer to trigger a re-calculation every second
    const timer = setInterval(() => {
      calculatePhaseAndTime();
    }, 1000);

    // Clean up the timer when the component unmounts or dependencies change
    return () => clearInterval(timer);
  }, [calculatePhaseAndTime]);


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
        if ((endHour * 60 + endMinute) <= (beginHour * 60 + beginMinute)) {
            throw new Error(`'timeEnd' (${item.timeEnd}) must be after 'timeBegin' (${item.timeBegin}) for phase '${item.phaseName}'.`);
        }

        if (typeof item.dayOfWeek !== 'string' || !validDays.includes(item.dayOfWeek)) {
          throw new Error(`Each phase must have a valid 'dayOfWeek' (e.g., "Monday"). Invalid: ${item.dayOfWeek}`);
        }
        return { phaseName: item.phaseName.trim(), timeBegin: item.timeBegin, timeEnd: item.timeEnd, dayOfWeek: item.dayOfWeek };
      });

      setSchedule(validatedSchedule);
      setError('');
      setIsEditingSchedule(isFromFile ? validatedSchedule.length === 0 : false);
    } catch (e) {
      setError(`Error parsing schedule: ${e.message}`);
      setSchedule([]);
      setCurrentScheduledPhase(null);
      setNextScheduledPhase(null);
      setTimeRemaining(0);
      setIsEditingSchedule(true);
    }
  }, []);

  // Effect hook to load schedule from file on component mount
  useEffect(() => {
    const fetchScheduleFile = async () => {
      try {
        const response = await fetch('./schedule.json');
        if (!response.ok) {
          setError("Could not load schedule. Please paste your schedule here.");
          setSchedule([]);
          setIsEditingSchedule(true);
          setJsonInput('');
          return;
        }
        const data = await response.json();
        setJsonInput(JSON.stringify(data, null, 2));
        loadAndValidateSchedule(JSON.stringify(data), true);
      } catch (e) {
        setError("Could not load schedule. Please paste your schedule here.");
        setSchedule([]);
        setIsEditingSchedule(true);
        setJsonInput('');
      }
    };

    fetchScheduleFile();
  }, [loadAndValidateSchedule]);

  // Handle manual loading from the textarea
  const handleManualLoadSchedule = () => {
    loadAndValidateSchedule(jsonInput, false);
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
    setJsonInput(sampleJsonString);
  };

  // Handle setting simulated time
  const handleSetSimulatedTime = () => {
    if (selectedDateTime) {
      const newSimulatedTime = new Date(selectedDateTime);
      if (!isNaN(newSimulatedTime.getTime())) {
        setSimulatedTime(newSimulatedTime);
        setShowTimePicker(false);
        setError('');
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
    setShowTimePicker(false);
    setError('');
    // Clear the ad-hoc phase as it was set in simulated time
    setAdHocActivePhase(null);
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
    const endTime = new Date(now.getTime() + duration * 60 * 1000);

    setAdHocActivePhase({
      name: name,
      startTime: now,
      endTime: endTime
    });
    setShowAdHocPicker(false);
    setError('');
    setAdHocPhaseNameInput('');
    setAdHocDurationInput('');
  };

  // Handle clearing ad-hoc phase
  const handleClearAdHocPhase = () => {
    setAdHocActivePhase(null);
    setShowAdHocPicker(false);
    setError('');
  };

  // Handle going back to the load screen
  const handleBackToLoadScreen = () => {
    setSchedule([]);
    setCurrentScheduledPhase(null);
    setNextScheduledPhase(null);
    setTimeRemaining(0);
    setAdHocActivePhase(null);
    setSimulatedTime(null);
    setSelectedDateTime('');
    setJsonInput('');
    setError('');
    setIsEditingSchedule(true);
  };


  // Determine the display name and time for the CURRENT SCHEDULED Phase
  const displayCurrentScheduledPhaseName = currentScheduledPhase ? currentScheduledPhase.phaseName : 'Off';
  const displayCurrentScheduledPhaseTime = currentScheduledPhase ? `${currentScheduledPhase.timeBegin} - ${currentScheduledPhase.timeEnd}` : '';

  // Determine the font size class for the current scheduled phase
  const currentScheduledPhaseFontSizeClass = adHocActivePhase
    ? 'text-2xl sm:text-3xl md:text-4xl'
    : 'text-4xl sm:text-5xl md:text-6xl';


  // Determine the display for the NEXT SCHEDULED phase, including label and name
  let nextPhaseDisplayContent;
  if (nextScheduledPhase) {
    const now = simulatedTime || new Date();
    const currentDayName = getDayName(now.getDay());
    
    // Check if the next phase is on a different day
    const isNextPhaseToday = nextScheduledPhase.dayOfWeek === currentDayName;
    const label = isNextPhaseToday ? 'Next:' : `${nextScheduledPhase.dayOfWeek}:`;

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
    <div className="min-h-screen w-full bg-gray-900 text-white font-inter flex flex-col items-center justify-center p-4">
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

      {/* Control buttons fixed at the top, responsive positioning */}
      <div className="fixed top-4 left-4 right-4 flex justify-between z-10">
        {!isEditingSchedule && (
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
        )}

        {!isEditingSchedule && (
          <div className="flex space-x-2">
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
      </div>

      {showTimePicker && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-20 p-4">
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

      {showAdHocPicker && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-20 p-4">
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


      <div className="bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm text-center border border-gray-700 p-4 mt-16 sm:mt-0">
        {isEditingSchedule && (
          <div className="mb-8 p-4 bg-gray-700 rounded-xl border border-gray-600">
            <h2 className="text-xl sm:text-2xl font-bold mb-4 text-blue-300">
              Please paste your schedule here.
            </h2>
            <textarea
              className="w-full h-48 p-4 mb-4 bg-gray-900 text-gray-200 rounded-lg border border-gray-600 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-y"
              placeholder='Paste your JSON schedule here, e.g.:
[
  { "dayOfWeek": "Monday", "phaseName": "Morning Routine", "timeBegin": "08:00", "timeEnd": "09:00" },
  { "dayOfWeek": "Monday", "phaseName": "Work Block 1", "timeBegin": "09:30", "timeEnd": "12:00" }
]'
              value={jsonInput}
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

        {!isEditingSchedule && schedule.length > 0 ? (
          <div className="space-y-6">
            <div className="p-3 bg-gray-700 rounded-lg border border-gray-600 w-fit mr-auto">
              <p className="text-xl sm:text-2xl font-mono text-gray-400">
                {currentMilitaryTime}
              </p>
            </div>

            {adHocActivePhase && (
              <div className="p-4 bg-gray-700 rounded-xl border border-gray-600">
                <p className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-teal-400">
                  {adHocActivePhase.name}
                </p>
                <p className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-teal-400 mt-2 animate-fade-pulse">
                  {formatTime(timeRemaining)}
                </p>
              </div>
            )}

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
