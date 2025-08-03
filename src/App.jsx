import React, { useState, useEffect, useCallback } from 'react';
// scheduleData import removed, as we will fetch it dynamically

// Main App component
function App() {
  // State to hold the parsed schedule
  const [schedule, setSchedule] = useState([]);
  // State to hold the current phase object
  const [currentPhase, setCurrentPhase] = useState(null);
  // State to hold the next phase object
  const [nextPhase, setNextPhase] = useState(null);
  // State to hold the time remaining until the next event (either end of current phase or start of next phase)
  const [timeRemaining, setTimeRemaining] = useState(0);
  // State to hold any error messages (e.g., from JSON parsing or file not found)
  const [error, setError] = useState('');

  // States for time simulation feature
  const [isEditingSchedule, setIsEditingSchedule] = useState(false); // Controls visibility of the schedule input area
  const [jsonInput, setJsonInput] = useState(''); // Holds raw JSON input for the textarea
  const [showTimePicker, setShowTimePicker] = useState(false); // Controls visibility of the time simulation picker
  const [selectedDateTime, setSelectedDateTime] = useState(''); // Holds the value of the datetime-local input
  const [simulatedTime, setSimulatedTime] = useState(null); // Stores the actively simulated Date object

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
      setCurrentPhase(null);
      setNextPhase(null);
      setTimeRemaining(0);
      return;
    }

    // Use simulatedTime if set, otherwise use real current time
    const now = simulatedTime || new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTimeInMinutes = currentHour * 60 + currentMinute;
    const currentDayName = getDayName(now.getDay());

    // Filter and sort schedule for the current day
    const dailySchedule = schedule
      .filter(phase => phase.dayOfWeek === currentDayName)
      .sort((a, b) => {
        const [ah, am] = a.timeBegin.split(':').map(Number);
        const [bh, bm] = b.timeBegin.split(':').map(Number);
        return (ah * 60 + am) - (bh * 60 + bm);
      });

    let foundCurrentPhase = null;
    let foundNextPhase = null;
    let timeToNextEvent = 0;

    // 1. Find the current active phase
    for (let i = 0; i < dailySchedule.length; i++) {
      const phase = dailySchedule[i];
      const [beginHour, beginMinute] = phase.timeBegin.split(':').map(Number);
      const [endHour, endMinute] = phase.timeEnd.split(':').map(Number);
      const phaseBeginTimeInMinutes = beginHour * 60 + beginMinute;
      const phaseEndTimeInMinutes = endHour * 60 + endMinute;

      if (currentTimeInMinutes >= phaseBeginTimeInMinutes && currentTimeInMinutes < phaseEndTimeInMinutes) {
        foundCurrentPhase = phase;
        // The "next event" is the end of this current phase
        const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), endHour, endMinute, 0);
        timeToNextEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));

        // The "next phase" would be the one immediately after this one in the daily schedule
        if (i + 1 < dailySchedule.length) {
          foundNextPhase = dailySchedule[i + 1];
        } else {
          // If this is the last phase of the day, the next phase is the first of the next scheduled day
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
          foundNextPhase = tempNextDaySchedule.length > 0 ? tempNextDaySchedule[0] : null;
        }
        break; // Found current phase, exit loop
      }
    }

    // 2. If no current phase found (meaning we are in an "off" period)
    if (!foundCurrentPhase) {
      // Find the next upcoming phase for today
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
        // Next event is the start of this phase today
        foundNextPhase = nextPhaseToday;
        const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(),
                                       nextPhaseToday.timeBegin.split(':')[0],
                                       nextPhaseToday.timeBegin.split(':')[1], 0);
        timeToNextEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));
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
          foundNextPhase = tempNextDaySchedule[0];
          const nextEventTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(),
                                         foundNextPhase.timeBegin.split(':')[0],
                                         foundNextPhase.timeBegin.split(':')[1], 0);
          nextEventTime.setDate(nextEventTime.getDate() + (nextDayIndex - now.getDay() + 7) % 7);
          if (nextEventTime.getTime() < now.getTime()) { // Handle case where next day is actually next week
             nextEventTime.setDate(nextEventTime.getDate() + 7);
          }
          timeToNextEvent = Math.max(0, Math.floor((nextEventTime.getTime() - now.getTime()) / 1000));
        } else {
          // No schedule found for any upcoming day at all
          foundNextPhase = null;
          timeToNextEvent = 0;
        }
      }
    }

    setCurrentPhase(foundCurrentPhase);
    setNextPhase(foundNextPhase);
    setTimeRemaining(timeToNextEvent);
  }, [schedule, simulatedTime]); // Add simulatedTime to dependencies

  // Effect hook for the timer countdown
  useEffect(() => {
    // Set up an interval to update the time remaining every second
    const timer = setInterval(() => {
      // Only decrement if not simulating, or if simulating and time is still positive
      if (!simulatedTime || (simulatedTime && timeRemaining > 0)) {
         setTimeRemaining(prevTime => {
            if (prevTime <= 1) {
              // If time runs out, recalculate phase and time immediately
              calculatePhaseAndTime();
              return 0;
            }
            return prevTime - 1;
         });
      }
    }, 1000); // Update every 1 second

    // Clear the interval when the component unmounts or dependencies change
    return () => clearInterval(timer);
  }, [calculatePhaseAndTime, simulatedTime, timeRemaining]); // Add simulatedTime and timeRemaining to dependencies

  // Function to load and validate schedule data (from file or manual input)
  const loadAndValidateSchedule = useCallback((dataToParse, isFromFile = false) => {
    try {
      const parsed = JSON.parse(dataToParse);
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
      setCurrentPhase(null);
      setNextPhase(null);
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
          setJsonInput(JSON.stringify([
            { "dayOfWeek": "Monday", "phaseName": "Example Phase", "timeBegin": "09:00", "timeEnd": "10:00" },
            { "dayOfWeek": "Monday", "phaseName": "Another Example", "timeBegin": "10:30", "timeEnd": "11:30" }
          ], null, 2));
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
        setJsonInput(JSON.stringify([
          { "dayOfWeek": "Monday", "phaseName": "Example Phase", "timeBegin": "09:00", "timeEnd": "10:00" },
          { "dayOfWeek": "Monday", "phaseName": "Another Example", "timeBegin": "10:30", "timeEnd": "11:30" }
        ], null, 2));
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

  // Determine the display name for the current phase
  const displayCurrentPhaseName = currentPhase ? currentPhase.phaseName : 'Off';

  // Determine the display for the next phase, including label and name
  let nextPhaseDisplayContent;
  if (nextPhase) {
    const now = simulatedTime || new Date(); // Use simulated time for display label logic too
    const currentDayName = getDayName(now.getDay());
    const label = nextPhase.dayOfWeek !== currentDayName ? 'Tomorrow:' : 'Next:';
    nextPhaseDisplayContent = (
      <>
        <span className="text-xl sm:text-2xl md:text-3xl font-bold text-purple-300">
          {label}
        </span>
        <span className="block text-2xl sm:text-3xl md:text-4xl font-bold text-purple-300 mt-1">
          {nextPhase.phaseName}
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
      {/* Clock Icon for Time Simulation */}
      <button
        onClick={() => setShowTimePicker(!showTimePicker)}
        className="absolute top-4 right-4 p-3 bg-gray-700 rounded-full shadow-lg hover:bg-gray-600 transition-colors duration-200 z-10"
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

      <div className="bg-gray-800 p-6 sm:p-8 md:p-10 rounded-2xl shadow-2xl w-full max-w-xl text-center border border-gray-700">
        {/* Schedule Input Area - Conditionally rendered */}
        {isEditingSchedule && (
          <div className="mb-8 p-4 bg-gray-700 rounded-xl border border-gray-600">
            <h2 className="text-xl sm:text-2xl font-bold mb-4 text-blue-300">
              {error} {/* Display the error message directly here */}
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
          </div>
        )}

        {/* Display Area */}
        {!isEditingSchedule && schedule.length > 0 ? (
          <div className="space-y-6">
            {/* Current Phase */}
            <div className="p-4 bg-gray-700 rounded-xl border border-gray-600">
              <p className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-yellow-300">
                {displayCurrentPhaseName}
              </p>
            </div>

            {/* Time to Next Event */}
            <div className="p-4 bg-gray-700 rounded-xl border border-gray-600">
              <p className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-teal-400">
                {formatTime(timeRemaining)}
              </p>
            </div>

            {/* Next Phase */}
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
