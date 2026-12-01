import { useState, useEffect, useMemo } from "react";
import { supabase } from "./lib/supabase";
import Login from "./Login";
import {
  getVehicles,
  getReminders,
  createVehicle,
  getServiceRecords,
  createServiceRecord,
  markReminderCompleted,
  askMaintenanceAdvice,
} from "./lib/api";
import {
  LayoutDashboard,
  CarFront,
  Wrench,
  CalendarClock,
  Settings,
  Bell,
  Search,
  Plus,
  ArrowUpRight,
  Fuel,
  Gauge,
  Clock,
  CheckCircle2,
  Bot,
  Menu,
  X,
  ChevronRight,
  CircleDollarSign,
  LogOut,
} from "lucide-react";
import "./App.css";

function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession();

      if (mounted) {
        if (error) {
          console.error("Session error:", error.message);
        }

        setSession(data?.session ?? null);
        setAuthLoading(false);
      }
    }

    loadSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);
  const [apiError, setApiError] = useState("");
  const [dataLoading, setDataLoading] = useState(true);
  const [activePage, setActivePage] = useState("Dashboard");
  const [vehicles, setVehicles] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [serviceRecords, setServiceRecords] = useState([]);
  const [showVehicleForm, setShowVehicleForm] = useState(false);
  const [vehicleName, setVehicleName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");


  const [showServiceForm, setShowServiceForm] = useState(false);
  const [serviceVehicleId, setServiceVehicleId] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [serviceDate, setServiceDate] = useState("");
  const [serviceCost, setServiceCost] = useState("");
  const [serviceOdometer, setServiceOdometer] = useState("");
  const [serviceNotes, setServiceNotes] = useState("");
  const [nextServiceDate, setNextServiceDate] = useState("");
  const [nextServiceKm, setNextServiceKm] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiVehicleId, setAiVehicleId] = useState("");
  useEffect(() => {
  if (!session) return;

  let active = true;
  async function loadDashboardData() {
    try {
      setApiError("");

     const [vehicleResult, reminderResult, serviceResult] = await Promise.all([
  getVehicles(),
  getReminders(),
  getServiceRecords(),
]);
      if (!active) return;

      const vehicleRows = vehicleResult.vehicles || [];
      const serviceRows = Array.isArray(serviceResult)
  ? serviceResult
  : serviceResult.records || [];

setServiceRecords(serviceRows);
      const reminderRows = Array.isArray(reminderResult)
        ? reminderResult
        : reminderResult.reminders || [];

      setVehicles(
        vehicleRows.map((vehicle) => ({
          id: vehicle.id,
          name: vehicle.name,
          number: vehicle.registration_number,
          year: vehicle.year || "—",
          km: Number(vehicle.current_km || 0).toLocaleString("en-IN"),
          fuel: vehicle.fuel_type || "Not specified",
          status: "Healthy",
          color: "blue",
        }))
      );

      setReminders(
        reminderRows
          .filter((reminder) => !reminder.is_completed)
          .map((reminder) => ({
            id: reminder.id,
            vehicle:
              vehicleRows.find((v) => v.id === reminder.vehicle_id)?.name ||
              "Vehicle",
            task: reminder.title,
            date: reminder.due_date || "No due date",
            status: "Upcoming",
          }))
      );
    } catch (error) {
      console.error("Dashboard loading failed:", error);
      if (active) setApiError(error.message);
    } finally {
      if (active) setDataLoading(false);
    }
  }

  loadDashboardData();

  return () => {
    active = false;
  };
}, [session]);

  const navigation = [
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "My Vehicles", icon: CarFront },
    { name: "Service History", icon: Wrench },
    { name: "Reminders", icon: CalendarClock },
    { name: "Expenses", icon: CircleDollarSign },
  ];

  const filteredVehicles = useMemo(() => vehicles.filter((vehicle) =>
    `${vehicle.name} ${vehicle.number} ${vehicle.fuel}`.toLowerCase().includes(searchTerm.toLowerCase())
  ), [vehicles, searchTerm]);
  const filteredReminders = useMemo(() => reminders.filter((reminder) =>
    `${reminder.task} ${reminder.vehicle}`.toLowerCase().includes(searchTerm.toLowerCase())
  ), [reminders, searchTerm]);
  const filteredServiceRecords = useMemo(() => serviceRecords.filter((record) =>
    `${record.service_type} ${vehicles.find((vehicle) => vehicle.id === record.vehicle_id)?.name || ""}`.toLowerCase().includes(searchTerm.toLowerCase())
  ), [serviceRecords, vehicles, searchTerm]);
  const expenseTotal = serviceRecords.reduce((sum, record) => sum + Number(record.cost || 0), 0);
  const currentDate = new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date());
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning!" : hour < 18 ? "Good afternoon!" : "Good evening!";

  async function addVehicle(event) {
  event.preventDefault();

  if (!vehicleName.trim() || !vehicleNumber.trim()) return;

  try {
    setApiError("");

    const savedVehicle = await createVehicle({
      name: vehicleName.trim(),
      registration_number: vehicleNumber.trim().toUpperCase(),
      brand: "",
      model: "",
      year: new Date().getFullYear(),
      fuel_type: "Not specified",
      current_km: 0,
    });

    const vehicle = savedVehicle.vehicle;

    const newVehicle = {
      id: vehicle.id,
      name: vehicle.name,
      number: vehicle.registration_number,
      year: vehicle.year || new Date().getFullYear(),
      km: Number(vehicle.current_km || 0).toLocaleString("en-IN"),
      fuel: vehicle.fuel_type || "Not specified",
      status: "Healthy",
      color: "blue",
    };

    setVehicles((previous) => [newVehicle, ...previous]);

    setVehicleName("");
    setVehicleNumber("");
    setShowVehicleForm(false);
    setActivePage("My Vehicles");
  } catch (error) {
    console.error("Vehicle creation failed:", error);
    setApiError(error.message || "Unable to add vehicle.");
  }
}
async function addServiceRecord(event) {
  event.preventDefault();

  if (!serviceVehicleId || !serviceType.trim() || !serviceDate) {
    setApiError("Please fill in all required service details.");
    return;
  }

  try {
    setApiError("");

    const response = await createServiceRecord({
      vehicle_id: serviceVehicleId,
      service_type: serviceType.trim(),
      service_date: serviceDate,
      cost: Number(serviceCost || 0),
      odometer_km: Number(serviceOdometer || 0),
      notes: serviceNotes.trim() || null,
      next_service_date: nextServiceDate || null,
      next_service_km: nextServiceKm ? Number(nextServiceKm) : null,
    });

    setServiceRecords((previous) => [
      response.service_record,
      ...previous,
    ]);

    setShowServiceForm(false);
    setServiceVehicleId("");
    setServiceType("");
    setServiceDate("");
    setServiceCost("");
    setServiceOdometer("");
    setServiceNotes("");
    setNextServiceDate("");
    setNextServiceKm("");

    setActivePage("Service History");
  } catch (error) {
    console.error("Service record creation failed:", error);
    setApiError(error.message || "Unable to save service record.");
  }
}  
async function completeReminder(id) {
  try {
    setApiError("");

    await markReminderCompleted(id);

    setReminders((previous) =>
      previous.filter((reminder) => reminder.id !== id)
    );
  } catch (error) {
    console.error("Reminder completion failed:", error);
    setApiError(error.message || "Unable to complete reminder.");
  }
}

async function submitAiQuestion(event) {
    event.preventDefault();
    const vehicle = vehicles.find((item) => String(item.id) === String(aiVehicleId));
    if (!vehicle || !aiQuestion.trim()) {
      setApiError("Choose a vehicle and enter a question first.");
      return;
    }
    setAiLoading(true);
    setApiError("");
    setAiAnswer("");
    try {
      const result = await askMaintenanceAdvice(aiQuestion.trim(), vehicle);
      setAiAnswer(result.advice);
    } catch (error) {
      setApiError(error.message || "Unable to get maintenance advice.");
    } finally {
      setAiLoading(false);
    }
}

  function renderDashboard() {
    return (
      <>
        <div className="welcome-section">
          <div>
            <p className="eyebrow">{currentDate.toUpperCase()}</p>
            <h1>{greeting}</h1>
            <p className="subtitle">
              Here's what's happening with your vehicles today.
            </p>
          </div>
          <button className="primary-button" onClick={() => setShowVehicleForm(true)}>
            <Plus size={18} /> Add vehicle
          </button>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-top">
              <span>Total vehicles</span>
              <CarFront className="stat-icon blue-icon" />
            </div>
            <h2>{vehicles.length.toString().padStart(2, "0")}</h2>
            <p>Your registered vehicles</p>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Pending services</span>
              <Wrench className="stat-icon orange-icon" />
            </div>
            <h2>{reminders.length.toString().padStart(2, "0")}</h2>
            <p>Services to keep track of</p>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Completed services</span>
              <CheckCircle2 className="stat-icon green-icon" />
            </div>
            <h2>{serviceRecords.length.toString().padStart(2, "0")}</h2>
            <p>Service records this year</p>
          </div>

          <div className="stat-card">
            <div className="stat-top">
              <span>Maintenance expenses</span>
              <CircleDollarSign className="stat-icon purple-icon" />
            </div>
            <h2>₹{expenseTotal.toLocaleString("en-IN")}</h2>
            <p>From your service records</p>
          </div>
        </div>

        <div className="content-grid">
          <section className="panel vehicle-panel">
            <div className="panel-heading">
              <div>
                <h3>My vehicles</h3>
                <p>Manage your registered vehicles</p>
              </div>
              <button className="text-button" onClick={() => setActivePage("My Vehicles")}>
                View all <ChevronRight size={16} />
              </button>
            </div>

            <div className="vehicle-list">
              {dataLoading ? <p className="empty-message">Loading your vehicles…</p> : filteredVehicles.slice(0, 3).map((vehicle) => (
                <div className="vehicle-item" key={vehicle.id}>
                  <div className={`vehicle-avatar ${vehicle.color}`}>
                    <CarFront size={27} />
                  </div>
                  <div className="vehicle-info">
                    <h4>{vehicle.name}</h4>
                    <p>{vehicle.number} Â· {vehicle.year}</p>
                    <span><Gauge size={13} /> {vehicle.km} km</span>
                  </div>
                  <span className={`status ${vehicle.status === "Healthy" ? "healthy" : "warning"}`}>
                    {vehicle.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel reminder-panel">
            <div className="panel-heading">
              <div>
                <h3>Upcoming reminders</h3>
                <p>Don't miss your next service</p>
              </div>
              <button className="text-button" onClick={() => setActivePage("Reminders")}>
                View all <ChevronRight size={16} />
              </button>
            </div>

            <div className="reminder-list">
              {dataLoading ? <p className="empty-message">Loading your reminders…</p> : filteredReminders.slice(0, 3).map((reminder) => (
                <div className="reminder-item" key={reminder.id}>
                  <div className="reminder-date">
                    <CalendarClock size={19} />
                  </div>
                  <div className="reminder-info">
                    <h4>{reminder.task}</h4>
                    <p>{reminder.vehicle}</p>
                    <span><Clock size={13} /> {reminder.date}</span>
                  </div>
                  <button
                    className="done-button"
                    onClick={() => completeReminder(reminder.id)}
                    title="Mark as completed"
                  >
                    <CheckCircle2 size={18} />
                  </button>
                </div>
              ))}
              {reminders.length === 0 && (
                <p className="empty-message">No pending reminders.</p>
              )}
            </div>
          </section>
        </div>

        <section className="ai-banner">
          <div className="ai-symbol"><Bot size={28} /></div>
          <div>
            <span className="ai-label">AUTOCARE AI ASSISTANT</span>
            <h3>Need help maintaining your vehicle?</h3>
            <p>Get helpful maintenance guidance and understand common vehicle issues.</p>
          </div>
          <button className="ai-button" onClick={() => setActivePage("AI Assistant")}>
            Ask AI <ArrowUpRight size={17} />
          </button>
        </section>
      </>
    );
  }

  function renderVehicles() {
    return (
      <>
        <div className="welcome-section">
          <div>
            <p className="eyebrow">YOUR GARAGE</p>
            <h1>My vehicles</h1>
            <p className="subtitle">All your registered vehicles in one place.</p>
          </div>
          <button className="primary-button" onClick={() => setShowVehicleForm(true)}>
            <Plus size={18} /> Add vehicle
          </button>
        </div>

        <div className="vehicle-cards">
          {filteredVehicles.map((vehicle) => (
            <div className="panel vehicle-detail-card" key={vehicle.id}>
              <div className={`large-car-icon ${vehicle.color}`}>
                <CarFront size={38} />
              </div>
              <span className={`status ${vehicle.status === "Healthy" ? "healthy" : "warning"}`}>
                {vehicle.status}
              </span>
              <h3>{vehicle.name}</h3>
              <p>{vehicle.number}</p>
              <div className="vehicle-specs">
                <span><Gauge size={15} /> {vehicle.km} km</span>
                <span><Fuel size={15} /> {vehicle.fuel}</span>
              </div>
            </div>
          ))}
          {!dataLoading && filteredVehicles.length === 0 && <p className="empty-message">No matching vehicles yet. Add one to get started.</p>}
        </div>
      </>
    );
  }

  function renderReminders() {
    return (
      <>
        <div className="welcome-section">
          <div>
            <p className="eyebrow">STAY ON TRACK</p>
            <h1>Service reminders</h1>
            <p className="subtitle">Keep your vehicle maintenance on schedule.</p>
          </div>
        </div>
        <section className="panel full-panel">
          {filteredReminders.map((reminder) => (
            <div className="reminder-item" key={reminder.id}>
              <div className="reminder-date"><CalendarClock size={19} /></div>
              <div className="reminder-info">
                <h4>{reminder.task}</h4>
                <p>{reminder.vehicle}</p>
                <span><Clock size={13} /> {reminder.date}</span>
              </div>
              <button className="done-button" onClick={() => completeReminder(reminder.id)}>
                <CheckCircle2 size={18} /> Done
              </button>
            </div>
          ))}
          {filteredReminders.length === 0 && <p className="empty-message">{reminders.length ? "No reminders match your search." : "All reminders completed!"}</p>}
        </section>
      </>
    );
  }

  function renderOtherPage() {
  if (activePage === "Service History") {
    return (
      <section className="panel">
       <div className="section-heading">
  <div>
    <h2>Service History</h2>
    <p>View your vehicle maintenance records.</p>
  </div>

  <button
    className="primary-button"
    onClick={() => {
      setServiceVehicleId(vehicles[0]?.id || "");
      setShowServiceForm(true);
    }}
    disabled={vehicles.length === 0}
  >
    <Plus size={18} /> Add Service
  </button>
</div>

        {filteredServiceRecords.length === 0 ? (
          <div className="empty-state">
            <Wrench size={36} />
            <h3>No service records yet</h3>
            <p>Your vehicle service records will appear here.</p>
          </div>
        ) : (
          <div className="service-record-list">
            {filteredServiceRecords.map((record) => {
              const vehicle = vehicles.find(
                (item) => item.id === record.vehicle_id
              );

              return (
                <div className="service-record-item" key={record.id}>
                  <div>
                    <h3>{record.service_type}</h3>
                    <p>{vehicle?.name || "Vehicle"}</p>
                    <p>
                      Service Date: {record.service_date || "—"}
                    </p>
                    <p>
                      Odometer: {Number(record.odometer_km || 0).toLocaleString("en-IN")} km
                    </p>
                    {record.next_service_date && (
                      <p>Next Service: {record.next_service_date}</p>
                    )}
                    {record.notes && <p>{record.notes}</p>}
                  </div>

                  <strong>
                    ₹{Number(record.cost || 0).toLocaleString("en-IN")}
                  </strong>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (activePage === "AI Assistant") {
    return (
      <section className="panel ai-page">
        <div className="section-heading"><div><h2>AutoCare AI Assistant</h2><p>Get maintenance guidance based on your vehicle details.</p></div></div>
        {vehicles.length ? <form className="ai-form" onSubmit={submitAiQuestion}>
          <label htmlFor="ai-vehicle">Vehicle</label>
          <select id="ai-vehicle" value={aiVehicleId} onChange={(event) => setAiVehicleId(event.target.value)} required>
            <option value="">Select a vehicle</option>
            {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.name} · {vehicle.number}</option>)}
          </select>
          <label htmlFor="ai-question">What would you like to know?</label>
          <textarea id="ai-question" value={aiQuestion} onChange={(event) => setAiQuestion(event.target.value)} placeholder="Describe a maintenance question or vehicle concern…" minLength={3} maxLength={1000} required />
          <button className="primary-button" type="submit" disabled={aiLoading}>{aiLoading ? "Getting advice…" : <><Bot size={17} /> Get advice</>}</button>
        </form> : <p className="empty-message">Add a vehicle before asking for tailored guidance.</p>}
        {aiAnswer && <div className="ai-answer"><h3>Maintenance guidance</h3><p>{aiAnswer}</p></div>}
        <p className="small-note">For safety critical issues, stop using the vehicle and contact a qualified mechanic.</p>
      </section>
    );
  }

  if (activePage === "Expenses") {
    return <section className="panel">
      <div className="section-heading"><div><h2>Maintenance expenses</h2><p>Costs recorded in your service history.</p></div><strong className="expense-total">₹{expenseTotal.toLocaleString("en-IN")}</strong></div>
      {filteredServiceRecords.length ? <div className="service-record-list">{filteredServiceRecords.map((record) => <div className="service-record-item" key={record.id}><div><h3>{record.service_type}</h3><p>{vehicles.find((vehicle) => vehicle.id === record.vehicle_id)?.name || "Vehicle"} · {record.service_date || "Date not set"}</p></div><strong>₹{Number(record.cost || 0).toLocaleString("en-IN")}</strong></div>)}</div> : <p className="empty-message">No expenses recorded. Add a service record to start tracking costs.</p>}
      <button className="primary-button" onClick={() => { setServiceVehicleId(vehicles[0]?.id || ""); setShowServiceForm(true); }} disabled={!vehicles.length}><Plus size={17} /> Add service expense</button>
    </section>;
  }

  if (activePage === "Settings") {
    return <section className="panel settings-panel"><h2>Account settings</h2><p>Signed in as {session?.user?.email || "your account"}</p><button className="secondary-button" onClick={async () => { const { error } = await supabase.auth.signOut(); if (error) setApiError(error.message); else setSession(null); }}><LogOut size={17} /> Sign out</button></section>;
  }

  return (
    <section className="panel placeholder-panel">
      <Settings size={42} />
      <h2>{activePage}</h2>
      <p>This section is ready.</p>
    </section>
  );
}

  
  
    if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        Loading AutoCare AI...
      </div>
    );
  }

  if (!session) {
    return <Login onLogin={setSession} />;
  }
  return (
    <div className="app-shell">
      {apiError && (
  <div
    role="alert"
    style={{
      margin: "12px 20px",
      padding: "12px 16px",
      background: "#fff0f0",
      color: "#c62828",
      borderRadius: "8px",
    }}
  >
    <span>{apiError}</span>
    <button type="button" className="clear-search" aria-label="Dismiss error" onClick={() => setApiError("")}><X size={16} /></button>
  </div>
)}
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Wrench size={22} /></div>
          <div>
            <strong>AutoCare<span> AI</span></strong>
            <small>VEHICLE MANAGEMENT</small>
          </div>
          <button className="close-menu" onClick={() => setMobileMenu(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="nav-label">MENU</div>
        <nav>
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.name}
                className={`nav-item ${activePage === item.name ? "active" : ""}`}
                onClick={() => {
                  setActivePage(item.name);
                  setMobileMenu(false);
                }}
              >
                <Icon size={19} />
                {item.name}
              </button>
            );
          })}
          <button
            className={`nav-item ${activePage === "AI Assistant" ? "active" : ""}`}
            onClick={() => {
              setActivePage("AI Assistant");
              setMobileMenu(false);
            }}
          >
            <Bot size={19} /> AI Assistant
          </button>
        </nav>

        <div className="sidebar-bottom">
          <button className={`nav-item ${activePage === "Settings" ? "active" : ""}`} onClick={() => { setActivePage("Settings"); setMobileMenu(false); }}>
            <Settings size={19} /> Settings
          </button>
          <div className="profile">
            <div className="profile-avatar">S</div>
        <div><strong>{session?.user?.email || "Vehicle Owner"}</strong><small>Personal account</small></div>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Open navigation menu" onClick={() => setMobileMenu(true)}>
            <Menu size={22} />
          </button>
          <div className="search-box">
            <Search size={18} />
            <input aria-label="Search vehicles and services" placeholder="Search vehicles, services..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
            {searchTerm && <button className="clear-search" onClick={() => setSearchTerm("")} aria-label="Clear search"><X size={14} /></button>}
          </div>
          <button className="notification-button" title={`${reminders.length} pending reminders`} aria-label={`${reminders.length} pending reminders`} onClick={() => setActivePage("Reminders")}>
            <Bell size={20} />
            <i />
          </button>
        </header>

        <div className="page-content">
          {activePage === "Dashboard" && renderDashboard()}
          {activePage === "My Vehicles" && renderVehicles()}
          {activePage === "Reminders" && renderReminders()}
          {!["Dashboard", "My Vehicles", "Reminders"].includes(activePage) && renderOtherPage()}
        </div>
      </main>

      {showVehicleForm && (
        <div className="modal-backdrop" onClick={() => setShowVehicleForm(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div>
                <h2>Add a vehicle</h2>
                <p>Enter your vehicle details.</p>
              </div>
              <button type="button" className="close-modal" aria-label="Close add vehicle form" onClick={() => setShowVehicleForm(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={addVehicle}>
              <label>Vehicle name</label>
              <input
                value={vehicleName}
                onChange={(event) => setVehicleName(event.target.value)}
                placeholder="e.g. Honda City"
                required
              />
              <label>Registration number</label>
              <input
                value={vehicleNumber}
                onChange={(event) => setVehicleNumber(event.target.value)}
                placeholder="e.g. KA 01 AB 1234"
                required
              />
              <button className="primary-button modal-submit" type="submit">
                <Plus size={18} /> Save vehicle
              </button>
            </form>
          </div>
        </div>
      )}

      {showServiceForm && (
        <div
          className="modal-backdrop"
          onClick={() => setShowServiceForm(false)}
        >
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-heading">
              <div>
                <h2>Add Service Record</h2>
                <p>Enter your vehicle maintenance details.</p>
              </div>
              <button
                className="close-modal"
                onClick={() => setShowServiceForm(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={addServiceRecord}>
              <label>Vehicle</label>
              <select
                value={serviceVehicleId}
                onChange={(event) => setServiceVehicleId(event.target.value)}
                required
              >
                <option value="">Select vehicle</option>
                {vehicles.map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.name} - {vehicle.number}
                  </option>
                ))}
              </select>

              <label>Service type</label>
              <input
                value={serviceType}
                onChange={(event) => setServiceType(event.target.value)}
                placeholder="e.g. Oil change"
                required
              />

              <label>Service date</label>
              <input
                type="date"
                value={serviceDate}
                onChange={(event) => setServiceDate(event.target.value)}
                required
              />

              <label>Service cost (₹)</label>
              <input
                type="number"
                min="0"
                value={serviceCost}
                onChange={(event) => setServiceCost(event.target.value)}
                placeholder="e.g. 2500"
              />

              <label>Odometer reading (km)</label>
              <input
                type="number"
                min="0"
                value={serviceOdometer}
                onChange={(event) => setServiceOdometer(event.target.value)}
                placeholder="e.g. 15000"
              />

              <label>Notes</label>
              <textarea
                value={serviceNotes}
                onChange={(event) => setServiceNotes(event.target.value)}
                placeholder="Additional service details"
              />

              <label>Next service date (optional)</label>
              <input
                type="date"
                value={nextServiceDate}
                onChange={(event) => setNextServiceDate(event.target.value)}
              />

              <label>Next service at (km, optional)</label>
              <input
                type="number"
                min="0"
                value={nextServiceKm}
                onChange={(event) => setNextServiceKm(event.target.value)}
                placeholder="e.g. 20000"
              />

              <button className="primary-button modal-submit" type="submit">
                <Plus size={18} /> Save Service Record
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
