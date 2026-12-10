
import { useEffect, useState } from "react";
import type { ReactNode, FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  Package,
  Truck,
  Bot,
  ArrowUpRight,
  CircleCheck,
  MapPin,
  Search,
  Plus,
  RefreshCw,
  X,
  ArrowRight,
} from "lucide-react";
import "./App.css";

type Page = "Overview" | "Shipments" | "Incidents" | "AI Agent";

type Shipment = {
  _id: string;
  shipmentId: string;
  origin: string;
  destination: string;
  currentLocation: string;
  status: string;
  estimatedDelivery: string | null;
  carrier: string;
  createdAt: string;
  updatedAt: string;
};

type ShipmentApiResponse = {
  success: boolean;
  count: number;
  data: Shipment[];
};

type Incident = {
  _id: string;
  incidentId: string;
  shipmentId: string;
  issue: string;
  severity: "Low" | "Medium" | "High";
  description: string;
  status: "Open" | "Resolved";
  detectedAt: string;
  createdAt: string;
  updatedAt: string;
};

type IncidentApiResponse = {
  success: boolean;
  count: number;
  data: Incident[];
};

type RetrievedEvidence = {
  source: string;
  chunk_number: number;
  similarity_score: number;
  content: string;
};

type SupportingEvidence = {
  source: string;
  chunk_number: number;
  similarity_score: number;
  excerpt: string;
};

type RecommendationEvidence = {
  recommendation: string;
  supporting_evidence: SupportingEvidence[];
  evidence_status: "supported" | "partially_supported" | "no_matching_evidence_retrieved" | string;
};

type InvestigationResult = {
  shipment_id: string;
  root_cause: string;
  investigation: string;
  recommended_actions: string;
  retrieved_sources: string[];
  retrieved_evidence?: RetrievedEvidence[];
  recommendation_evidence?: RecommendationEvidence[];
  shipment_status?: string;
  estimated_delivery?: string;
  is_overdue?: boolean;
  overdue_hours?: number | null;
  severity?: string;
  validation_status?: string;
  validation_message?: string;
};

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const emptyForm = {
  shipmentId: "",
  origin: "",
  destination: "",
  currentLocation: "",
  status: "Pending",
  estimatedDelivery: "",
  carrier: "",
};

function getStatusClass(status: string) {
  switch (status) {
    case "Delayed":
    case "Cancelled":
      return "red";
    case "Pending":
      return "yellow";
    case "Delivered":
    case "In Transit":
      return "green";
    default:
      return "yellow";
  }
}

function formatETA(dateString: string | null, status: string) {
  if (status === "Delivered") return "Delivered";
  if (!dateString) return "Not provided";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function App() {
  const [apiStatus, setApiStatus] = useState("Checking...");
  const [activePage, setActivePage] = useState<Page>("Overview");
  const [search, setSearch] = useState("");
  const [selectedShipmentId, setSelectedShipmentId] = useState("");
  const [investigating, setInvestigating] = useState(false);
  const [investigationError, setInvestigationError] = useState("");
  const [investigationResult, setInvestigationResult] =
    useState<InvestigationResult | null>(null);

  // Shipment state
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [shipmentError, setShipmentError] = useState("");

  // Incident state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [incidentsLoading, setIncidentsLoading] = useState(true);
  const [incidentError, setIncidentError] = useState("");
  const [incidentActionMessage, setIncidentActionMessage] = useState("");
  const [incidentActionError, setIncidentActionError] = useState("");
  const [detecting, setDetecting] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  // Fetch shipments
  async function loadShipments() {
    setLoading(true);
    setShipmentError("");

    try {
      const response = await fetch(`${API_URL}/shipments`);

      if (!response.ok) {
        throw new Error("Unable to retrieve shipments.");
      }

      const result: ShipmentApiResponse = await response.json();

      if (!result.success || !Array.isArray(result.data)) {
        throw new Error("Unexpected shipment API response.");
      }

      setShipments(result.data);
    } catch (error) {
      setShipmentError(
        error instanceof Error
          ? error.message
          : "Unable to load shipments."
      );
    } finally {
      setLoading(false);
    }
  }

  // Fetch incidents
  async function loadIncidents() {
    setIncidentsLoading(true);
    setIncidentError("");

    try {
      const response = await fetch(`${API_URL}/incidents`);

      if (!response.ok) {
        throw new Error("Unable to retrieve incidents.");
      }

      const result: IncidentApiResponse = await response.json();

      if (!result.success || !Array.isArray(result.data)) {
        throw new Error("Unexpected incident API response.");
      }

      setIncidents(result.data);
    } catch (error) {
      setIncidentError(
        error instanceof Error
          ? error.message
          : "Unable to load incidents."
      );
    } finally {
      setIncidentsLoading(false);
    }
  }

  // Run shipment delay detection
  async function runDelayDetection() {
    setDetecting(true);
    setIncidentActionMessage("");
    setIncidentActionError("");

    try {
      const response = await fetch(`${API_URL}/incidents/detect`, {
        method: "POST",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Delay detection failed.");
      }

      const data = result.data;

      const checked = data.checked ?? 0;
      const created = data.incidentsCreated ?? 0;
      const reopened = data.incidentsReopened ?? 0;
      const alreadyOpen = data.existingIncidents ?? 0;

      setIncidentActionMessage(
        `Detection complete: ${checked} overdue shipment(s) checked, ` +
        `${created} new incident(s) created, ` +
        `${reopened} resolved incident(s) reopened, ` +
        `${alreadyOpen} incident(s) already open.`
      );

      await Promise.all([loadIncidents(), loadShipments()]);
    } catch (error) {
      setIncidentActionError(
        error instanceof Error
          ? error.message
          : "Delay detection failed."
      );
    } finally {
      setDetecting(false);
    }
  }

  // Resolve an incident
  async function resolveIncident(incidentId: string) {
    const confirmed = window.confirm(
      `Are you sure you want to resolve incident ${incidentId}?`
    );

    if (!confirmed) return;

    setResolvingId(incidentId);
    setIncidentActionMessage("");
    setIncidentActionError("");

    try {
      const response = await fetch(
        `${API_URL}/incidents/${encodeURIComponent(incidentId)}/resolve`,
        {
          method: "PATCH",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to resolve incident."
        );
      }

      setIncidentActionMessage(
        `Incident ${incidentId} resolved successfully.`
      );

      await loadIncidents();
    } catch (error) {
      setIncidentActionError(
        error instanceof Error
          ? error.message
          : "Unable to resolve incident."
      );
    } finally {
      setResolvingId(null);
    }
  }

  // Run an AI investigation for the selected shipment
  async function investigateShipment() {
    const shipment = shipments.find(
      (item) => item.shipmentId === selectedShipmentId
    );

    if (!shipment) {
      setInvestigationError("Please select a shipment first.");
      return;
    }

    setInvestigating(true);
    setInvestigationError("");
    setInvestigationResult(null);

    const issue = shipment.status === "Delayed"
      ? "Delivery delay"
      : `Shipment status: ${shipment.status}`;

    const description = [
      `Shipment ${shipment.shipmentId} travels from ${shipment.origin} to ${shipment.destination}.`,
      `Carrier: ${shipment.carrier}.`,
      `Current status: ${shipment.status}.`,
      ...(shipment.estimatedDelivery
        ? [`Estimated delivery: ${new Date(shipment.estimatedDelivery).toISOString()}.`]
        : []),
      `Current location: ${shipment.currentLocation}.`,
    ].join(" ");

    try {
      const response = await fetch(`${API_URL}/ai/investigate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shipment_id: shipment.shipmentId,
          issue,
          description,
          current_location: shipment.currentLocation,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof result.detail === "string"
            ? result.detail
            : typeof result.message === "string"
              ? result.message
              : "AI investigation failed. Please try again."
        );
      }

      setInvestigationResult(result as InvestigationResult);
    } catch (error) {
      setInvestigationError(
        error instanceof Error
          ? error.message
          : "Unable to connect to the AI service."
      );
    } finally {
      setInvestigating(false);
    }
  }

  // Backend health check
  async function checkBackend() {
    setApiStatus("Checking...");

    try {
      const response = await fetch(`${API_URL}/health`);

      if (!response.ok) {
        throw new Error("Backend unavailable");
      }

      const data: { status?: string } = await response.json();

      setApiStatus(
        data.status === "healthy"
          ? "Connected"
          : "Unexpected response"
      );

      await Promise.all([loadShipments(), loadIncidents()]);
    } catch {
      setApiStatus("Disconnected");
    }
  }

  // Initial dashboard loading
  useEffect(() => {
    async function initializeDashboard() {
      try {
        const response = await fetch(`${API_URL}/health`);

        if (!response.ok) {
          throw new Error("Backend unavailable");
        }

        const data: { status?: string } = await response.json();

        setApiStatus(
          data.status === "healthy"
            ? "Connected"
            : "Unexpected response"
        );
      } catch {
        setApiStatus("Disconnected");
      }

      await Promise.all([loadShipments(), loadIncidents()]);
    }

    initializeDashboard();
  }, []);

  // Shipment search
  const filteredShipments = shipments.filter((shipment) =>
    `${shipment.shipmentId} ${shipment.origin} ${shipment.destination} ${shipment.status} ${shipment.currentLocation}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  // Dashboard statistics
  const inTransitCount = shipments.filter(
    (shipment) => shipment.status === "In Transit"
  ).length;

  const delayedCount = shipments.filter(
    (shipment) => shipment.status === "Delayed"
  ).length;

  const resolvedIncidentCount = incidents.filter(
    (incident) => incident.status === "Resolved"
  ).length;

  // Page routing
  function renderPage() {
    switch (activePage) {
      case "Overview":
        return (
          <OverviewPage
            shipments={shipments}
            loading={loading}
            error={shipmentError}
            inTransitCount={inTransitCount}
            delayedCount={delayedCount}
            resolvedIncidentCount={resolvedIncidentCount}
            onNavigate={setActivePage}
          />
        );

      case "Shipments":
        return (
          <ShipmentsPage
            search={search}
            setSearch={setSearch}
            shipments={filteredShipments}
            loading={loading}
            error={shipmentError}
            onRefresh={loadShipments}
          />
        );

      case "Incidents":
        return (
          <IncidentsPage
            incidents={incidents}
            loading={incidentsLoading}
            error={incidentError}
            actionMessage={incidentActionMessage}
            actionError={incidentActionError}
            detecting={detecting}
            resolvingId={resolvingId}
            onRefresh={loadIncidents}
            onDetect={runDelayDetection}
            onResolve={resolveIncident}
          />
        );

      case "AI Agent":
        return (
          <AgentPage
            shipments={shipments}
            selectedShipmentId={selectedShipmentId}
            setSelectedShipmentId={(value) => {
              setSelectedShipmentId(value);
              setInvestigationResult(null);
              setInvestigationError("");
            }}
            investigating={investigating}
            error={investigationError}
            result={investigationResult}
            onSubmit={investigateShipment}
          />
        );
    }
  }

  const navigation: {
    name: Page;
    icon: ReactNode;
  }[] = [
    { name: "Overview", icon: <Activity size={18} /> },
    { name: "Shipments", icon: <Package size={18} /> },
    { name: "Incidents", icon: <AlertTriangle size={18} /> },
    { name: "AI Agent", icon: <Bot size={18} /> },
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Bot size={25} />
          </div>

          <div>
            <h2>LogiPilot</h2>
            <span>AI OPERATIONS</span>
          </div>
        </div>

        <nav>
          <p className="nav-heading">WORKSPACE</p>

          {navigation.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${
                activePage === item.name ? "active" : ""
              }`}
              onClick={() => {
                setActivePage(item.name);
                setSearch("");
              }}
            >
              {item.icon}
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="user-avatar">LP</div>

          <div>
            <strong>Operations Team</strong>
            <span>Administrator</span>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <span className="breadcrumb">
              Workspace / {activePage}
            </span>
            <h1>{activePage}</h1>
          </div>

          <button className="status-button" onClick={checkBackend}>
            <span
              className={`status-dot ${
                apiStatus === "Connected" ? "online" : ""
              }`}
            />
            API: {apiStatus}
          </button>
        </header>

        {renderPage()}

        <footer>
          LogiPilot AI · Intelligent Logistics Operations
        </footer>
      </main>
    </div>
  );
}

// ==========================================
// OVERVIEW PAGE
// ==========================================

function OverviewPage({
  shipments,
  loading,
  error,
  inTransitCount,
  delayedCount,
  resolvedIncidentCount,
  onNavigate,
}: {
  shipments: Shipment[];
  loading: boolean;
  error: string;
  inTransitCount: number;
  delayedCount: number;
  resolvedIncidentCount: number;
  onNavigate: (page: Page) => void;
}) {
  return (
    <>
      <section className="welcome">
        <div>
          <span className="eyebrow">
            INTELLIGENT LOGISTICS PLATFORM
          </span>

          <h2>Welcome to LogiPilot AI</h2>

          <p>
            Monitor shipments, investigate incidents and let AI
            assist your logistics operations.
          </p>
        </div>

        <div className="welcome-icon">
          <Bot size={54} />
        </div>
      </section>

      <section className="stats">
        <StatCard
          title="Total Shipments"
          value={loading ? "..." : String(shipments.length)}
          icon={<Package />}
          note="Live database records"
        />

        <StatCard
          title="In Transit"
          value={loading ? "..." : String(inTransitCount)}
          icon={<Truck />}
          note="Live shipment records"
        />

        <StatCard
          title="Delayed Shipments"
          value={loading ? "..." : String(delayedCount)}
          icon={<AlertTriangle />}
          note="Requires attention"
        />

        <StatCard
          title="Resolved Incidents"
          value={String(resolvedIncidentCount)}
          icon={<CircleCheck />}
          note="Live incident records"
        />
      </section>

      <section className="content-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <h3>Recent Shipments</h3>
              <p>Live shipment activity from MongoDB</p>
            </div>

            <button
              className="icon-button"
              onClick={() => onNavigate("Shipments")}
              aria-label="View all shipments"
            >
              <ArrowUpRight size={20} />
            </button>
          </div>

          {loading && (
            <p className="empty-state">Loading shipments...</p>
          )}

          {!loading && error && (
            <p className="empty-state">{error}</p>
          )}

          {!loading && !error && shipments.length === 0 && (
            <p className="empty-state">No shipments found.</p>
          )}

          {!loading &&
            !error &&
            shipments.slice(0, 3).map((shipment) => (
              <div className="shipment" key={shipment._id}>
                <div>
                  <strong>{shipment.shipmentId}</strong>
                  <span>
                    {shipment.origin} → {shipment.destination}
                  </span>
                </div>

                <span className={`pill ${getStatusClass(shipment.status)}`}>
                  {shipment.status}
                </span>
              </div>
            ))}
        </div>

        <div className="panel ai-panel">
          <div className="ai-heading">
            <Bot size={25} />
            <h3>AI Operations Agent</h3>
          </div>

          <p>
            Investigate shipment incidents and receive
            AI-assisted resolution recommendations.
          </p>

          <div className="agent-status">
            <span className="status-dot online" />
            Development environment ready
          </div>

          <button
            className="primary-button"
            onClick={() => onNavigate("AI Agent")}
          >
            Open AI Agent
          </button>
        </div>
      </section>
    </>
  );
}

// ==========================================
// SHIPMENTS PAGE
// ==========================================

function ShipmentsPage({
  search,
  setSearch,
  shipments,
  loading,
  error,
  onRefresh,
}: {
  search: string;
  setSearch: (value: string) => void;
  shipments: Shipment[];
  loading: boolean;
  error: string;
  onRefresh: () => Promise<void>;
}) {
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [formData, setFormData] = useState(emptyForm);

  function updateField(
    field: keyof typeof emptyForm,
    value: string
  ) {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function openCreateForm() {
    setEditingId(null);
    setFormData(emptyForm);
    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  function openEditForm(shipment: Shipment) {
    const deliveryDate = shipment.estimatedDelivery
      ? new Date(shipment.estimatedDelivery)
      : null;

    const localDeliveryDate = deliveryDate && !Number.isNaN(deliveryDate.getTime())
      ? new Date(
          deliveryDate.getTime() -
            deliveryDate.getTimezoneOffset() * 60000
        )
          .toISOString()
          .slice(0, 16)
      : "";

    setEditingId(shipment.shipmentId);

    setFormData({
      shipmentId: shipment.shipmentId,
      origin: shipment.origin,
      destination: shipment.destination,
      currentLocation: shipment.currentLocation,
      status: shipment.status,
      estimatedDelivery: localDeliveryDate,
      carrier: shipment.carrier,
    });

    setFormError("");
    setSuccessMessage("");
    setShowForm(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setFormError("");
    setSuccessMessage("");

    if (new Date(formData.estimatedDelivery) <= new Date()) {
      setFormError(
        "Estimated delivery must be a future date and time."
      );
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...formData,
        shipmentId: formData.shipmentId.trim(),
        origin: formData.origin.trim(),
        destination: formData.destination.trim(),
        currentLocation: formData.currentLocation.trim(),
        carrier: formData.carrier.trim(),
        estimatedDelivery: new Date(
          formData.estimatedDelivery
        ).toISOString(),
      };

      const isEditing = editingId !== null;

      const url = isEditing
        ? `${API_URL}/shipments/${encodeURIComponent(editingId)}`
        : `${API_URL}/shipments`;

      const response = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message ||
            `Unable to ${isEditing ? "update" : "create"} shipment.`
        );
      }

      setSuccessMessage(
        isEditing
          ? "Shipment updated successfully!"
          : "Shipment created successfully!"
      );

      setFormData(emptyForm);
      setEditingId(null);
      setShowForm(false);

      await onRefresh();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(shipmentId: string) {
    const confirmed = window.confirm(
      `Are you sure you want to delete shipment ${shipmentId}?`
    );

    if (!confirmed) return;

    setDeletingId(shipmentId);
    setFormError("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `${API_URL}/shipments/${encodeURIComponent(shipmentId)}`,
        {
          method: "DELETE",
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to delete shipment."
        );
      }

      if (editingId === shipmentId) {
        setShowForm(false);
        setEditingId(null);
        setFormData(emptyForm);
      }

      setSuccessMessage("Shipment deleted successfully!");

      await onRefresh();
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to delete shipment."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="panel page-panel">
      <div className="panel-header">
        <div>
          <h3>Shipment Management</h3>
          <p>Manage live shipment records from MongoDB</p>
        </div>

        <div className="shipment-actions">
          <button
            className="icon-button"
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh shipments"
          >
            <RefreshCw size={18} />
          </button>

          <button
            className="primary-button"
            type="button"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
                setEditingId(null);
                setFormData(emptyForm);
                setFormError("");
              } else {
                openCreateForm();
              }
            }}
          >
            {showForm ? (
              <>
                <X size={17} /> Close
              </>
            ) : (
              <>
                <Plus size={17} /> Add Shipment
              </>
            )}
          </button>
        </div>
      </div>

      {showForm && (
        <form className="shipment-form" onSubmit={handleSubmit}>
          <h3>
            {editingId ? `Edit ${editingId}` : "Create New Shipment"}
          </h3>

          <div className="shipment-form-grid">
            <label>
              Shipment ID
              <input
                required
                disabled={editingId !== null}
                value={formData.shipmentId}
                onChange={(e) =>
                  updateField("shipmentId", e.target.value)
                }
                placeholder="SHIP-1002"
              />
            </label>

            <label>
              Carrier
              <input
                required
                value={formData.carrier}
                onChange={(e) =>
                  updateField("carrier", e.target.value)
                }
                placeholder="DHL"
              />
            </label>

            <label>
              Origin
              <input
                required
                value={formData.origin}
                onChange={(e) =>
                  updateField("origin", e.target.value)
                }
                placeholder="Berlin"
              />
            </label>

            <label>
              Destination
              <input
                required
                value={formData.destination}
                onChange={(e) =>
                  updateField("destination", e.target.value)
                }
                placeholder="Hamburg"
              />
            </label>

            <label>
              Current Location
              <input
                required
                value={formData.currentLocation}
                onChange={(e) =>
                  updateField("currentLocation", e.target.value)
                }
                placeholder="Magdeburg"
              />
            </label>

            <label>
              Shipment Status
              <select
                value={formData.status}
                onChange={(e) =>
                  updateField("status", e.target.value)
                }
              >
                <option value="Pending">Pending</option>
                <option value="In Transit">In Transit</option>
                <option value="Delayed">Delayed</option>
                <option value="Delivered">Delivered</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </label>

            <label className="full-width">
              Estimated Delivery
              <input
                required
                type="datetime-local"
                value={formData.estimatedDelivery}
                onChange={(e) =>
                  updateField("estimatedDelivery", e.target.value)
                }
              />
            </label>
          </div>

          {formError && (
            <p className="form-error">{formError}</p>
          )}

          <button
            className="primary-button"
            type="submit"
            disabled={saving}
          >
            {saving
              ? "Saving..."
              : editingId
                ? "Update Shipment"
                : "Save Shipment"}
          </button>
        </form>
      )}

      {formError && !showForm && (
        <p className="form-error">{formError}</p>
      )}

      {successMessage && (
        <p className="form-success">{successMessage}</p>
      )}

      <div className="search-box">
        <Search size={18} />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search shipment ID, route or status..."
        />
      </div>

      {loading && (
        <p className="empty-state">Loading shipments...</p>
      )}

      {!loading && error && (
        <p className="empty-state">{error}</p>
      )}

      {!loading && !error && (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Shipment ID</th>
                <th>Route</th>
                <th>Current Location</th>
                <th>ETA</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {shipments.map((shipment) => (
                <tr key={shipment._id}>
                  <td>
                    <strong>{shipment.shipmentId}</strong>
                  </td>

                  <td>
                    {shipment.origin} → {shipment.destination}
                  </td>

                  <td>
                    <MapPin size={14} /> {shipment.currentLocation}
                  </td>

                  <td>
                    {formatETA(
                      shipment.estimatedDelivery,
                      shipment.status
                    )}
                  </td>

                  <td>
                    <span
                      className={`pill ${getStatusClass(shipment.status)}`}
                    >
                      {shipment.status}
                    </span>
                  </td>

                  <td>
                    <div className="row-actions">
                      <button
                        className="action-button edit-button"
                        type="button"
                        onClick={() => openEditForm(shipment)}
                        disabled={deletingId !== null || saving}
                      >
                        Edit
                      </button>

                      <button
                        className="action-button delete-button"
                        type="button"
                        onClick={() =>
                          handleDelete(shipment.shipmentId)
                        }
                        disabled={
                          deletingId === shipment.shipmentId || saving
                        }
                      >
                        {deletingId === shipment.shipmentId
                          ? "Deleting..."
                          : "Delete"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {shipments.length === 0 && (
            <p className="empty-state">
              No matching shipments found.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

// ==========================================
// INCIDENTS PAGE
// ==========================================

function IncidentsPage({
  incidents,
  loading,
  error,
  actionMessage,
  actionError,
  detecting,
  resolvingId,
  onRefresh,
  onDetect,
  onResolve,
}: {
  incidents: Incident[];
  loading: boolean;
  error: string;
  actionMessage: string;
  actionError: string;
  detecting: boolean;
  resolvingId: string | null;
  onRefresh: () => Promise<void>;
  onDetect: () => Promise<void>;
  onResolve: (incidentId: string) => Promise<void>;
}) {
  const openCount = incidents.filter(
    (incident) => incident.status === "Open"
  ).length;

  return (
    <section className="panel page-panel">
      <div className="panel-header">
        <div>
          <h3>Shipment Incidents</h3>
          <p>Live operational exceptions stored in MongoDB</p>
        </div>

        <div className="shipment-actions">
          <button
            className="icon-button"
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh incidents"
          >
            <RefreshCw size={18} />
          </button>

          <button
            className="primary-button"
            type="button"
            onClick={onDetect}
            disabled={detecting}
          >
            {detecting
              ? "Checking shipments..."
              : "Run Delay Detection"}
          </button>
        </div>
      </div>

      <div className="agent-status">
        <span className="status-dot online" />
        {openCount} open incident(s) · {incidents.length} total incident(s)
      </div>

      {actionMessage && (
        <p className="form-success">{actionMessage}</p>
      )}

      {actionError && (
        <p className="form-error">{actionError}</p>
      )}

      {error && (
        <p className="form-error">{error}</p>
      )}

      {loading && (
        <p className="empty-state">Loading incidents...</p>
      )}

      {!loading && !error && incidents.length === 0 && (
        <p className="empty-state">
          No incidents found. Select "Run Delay Detection" to check
          for overdue shipments.
        </p>
      )}

      {!loading &&
        incidents.map((incident) => (
          <div className="incident-card" key={incident._id}>
            <div className="incident-top">
              <strong>
                {incident.incidentId} · {incident.shipmentId}
              </strong>

              <span
                className={`pill ${
                  incident.severity === "High"
                    ? "red"
                    : incident.severity === "Medium"
                      ? "yellow"
                      : "green"
                }`}
              >
                {incident.severity} priority
              </span>
            </div>

            <h4>{incident.issue}</h4>

            <p>{incident.description}</p>

            <div className="incident-top">
              <span
                className={`pill ${
                  incident.status === "Open" ? "yellow" : "green"
                }`}
              >
                {incident.status}
              </span>

              {incident.status === "Open" && (
                <button
                  className="action-button edit-button"
                  type="button"
                  onClick={() => onResolve(incident.incidentId)}
                  disabled={resolvingId !== null}
                >
                  {resolvingId === incident.incidentId
                    ? "Resolving..."
                    : "Resolve Incident"}
                </button>
              )}
            </div>

            <p className="incident-date">
              Detected: {formatETA(incident.detectedAt, "")}
            </p>
          </div>
        ))}
    </section>
  );
}

// Render the plain Markdown returned by the AI service without injecting HTML.
function MarkdownContent({
  content,
  suppressLeadingHeading,
}: {
  content: string;
  suppressLeadingHeading?: string;
}) {
  const lines = (content || "").replace(/\r\n/g, "\n").split("\n");

  // The surrounding report card already displays this section title.
  // Remove only a matching first non-empty heading from the content.
  if (suppressLeadingHeading) {
    const firstContentLine = lines.findIndex((line) => line.trim().length > 0);
    if (firstContentLine >= 0) {
      const headingText = suppressLeadingHeading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const headingPattern = new RegExp(
        `^(?:#{1,6}\\s*)?\\*{0,2}${headingText}\\*{0,2}\\s*:?[\\s]*$`,
        "i"
      );
      if (headingPattern.test(lines[firstContentLine].trim())) {
        lines.splice(firstContentLine, 1);
      }
    }
  }
  const blocks: ReactNode[] = [];
  let paragraph: string[] = [];
  let listItems: { text: string; ordered: boolean }[] = [];

  const renderInline = (value: string): ReactNode[] =>
    value.split(/(\*\*.*?\*\*)/g).filter(Boolean).map((part, index) =>
      part.startsWith("**") && part.endsWith("**")
        ? <strong key={index}>{part.slice(2, -2)}</strong>
        : <span key={index}>{part.replace(/\\\*/g, "*")}</span>
    );

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(
        <p key={`p-${blocks.length}`}>{renderInline(paragraph.join(" "))}</p>
      );
      paragraph = [];
    }
  };

  const flushList = () => {
    if (listItems.length) {
      const ordered = listItems[0].ordered;
      const items = listItems;
      blocks.push(
        ordered
          ? <ol key={`ol-${blocks.length}`}>{items.map((item, index) => <li key={index}>{renderInline(item.text)}</li>)}</ol>
          : <ul key={`ul-${blocks.length}`}>{items.map((item, index) => <li key={index}>{renderInline(item.text)}</li>)}</ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      return;
    }

    const heading = line.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push(<h5 key={`h-${blocks.length}`}>{renderInline(heading[1])}</h5>);
      return;
    }

    const numbered = line.match(/^\d+[.)]\s+(.+)$/);
    const bullet = line.match(/^[-*•]\s+(.+)$/);
    if (numbered || bullet) {
      flushParagraph();
      const ordered = Boolean(numbered);
      const text = (numbered || bullet)![1];
      if (listItems.length && listItems[0].ordered !== ordered) flushList();
      listItems.push({ text, ordered });
      return;
    }

    flushList();
    // Treat standalone bold labels as subheadings, not body paragraphs.
    if (/^\*\*.+\*\*$/.test(line)) {
      flushParagraph();
      blocks.push(<h5 key={`h-${blocks.length}`}>{line.slice(2, -2)}</h5>);
    } else {
      paragraph.push(line);
    }
  });

  flushParagraph();
  flushList();

  return <div className="ai-markdown">{blocks}</div>;
}

// ==========================================
// AI AGENT PAGE
// ==========================================

function AgentPage({
  shipments,
  selectedShipmentId,
  setSelectedShipmentId,
  investigating,
  error,
  result,
  onSubmit,
}: {
  shipments: Shipment[];
  selectedShipmentId: string;
  setSelectedShipmentId: (value: string) => void;
  investigating: boolean;
  error: string;
  result: InvestigationResult | null;
  onSubmit: () => void;
}) {
  const selectedShipment = shipments.find(
    (shipment) => shipment.shipmentId === selectedShipmentId
  );

  return (
    <section className="panel page-panel agent-page">
      <div className="agent-card-heading">
        <div className="agent-icon">
          <Bot size={27} />
        </div>
        <div>
          <h3>LogiPilot AI Investigation Agent</h3>
          <p>Intelligent shipment analysis and resolution assistance</p>
        </div>
      </div>

      <div className="agent-intro">
        <h2>Investigate shipment exceptions with AI</h2>
        <p>
          Select a shipment and let your LangGraph agent investigate potential
          issues using Llama 3.2 and your logistics knowledge base.
        </p>
      </div>

      <form
        className="agent-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!investigating && selectedShipmentId) onSubmit();
        }}
      >
        <div className="agent-field">
          <label htmlFor="shipment-select">SELECT SHIPMENT</label>
          <div className="agent-select-wrapper">
            <Package size={19} />
            <select
              id="shipment-select"
              value={selectedShipmentId}
              onChange={(event) => setSelectedShipmentId(event.target.value)}
              disabled={investigating || shipments.length === 0}
            >
              <option value="">Choose a shipment to investigate</option>
              {shipments.map((shipment) => (
                <option key={shipment._id} value={shipment.shipmentId}>
                  {shipment.shipmentId} — {shipment.origin} to {shipment.destination} ({shipment.status})
                </option>
              ))}
            </select>
          </div>
          <span className="agent-field-hint">
            {selectedShipment
              ? `Current location: ${selectedShipment.currentLocation} · Carrier: ${selectedShipment.carrier}`
              : "Choose a shipment from your live database records."}
          </span>
        </div>

        <button
          className="agent-investigate-button"
          type="submit"
          disabled={investigating || !selectedShipmentId || shipments.length === 0}
        >
          {investigating ? (
            <>
              <span className="agent-spinner" />
              Investigating shipment...
            </>
          ) : (
            <>
              <Bot size={19} />
              Investigate with AI
              <ArrowRight size={18} />
            </>
          )}
        </button>
      </form>

      {shipments.length === 0 && (
        <p className="empty-state">No shipments available. Add a shipment first.</p>
      )}

      {error && <p className="form-error">{error}</p>}

      {investigating && (
        <div className="agent-loading">
          <span className="agent-spinner" />
          <div>
            <strong>AI investigation in progress</strong>
            <p>
              Retrieving logistics knowledge and analyzing shipment details.
              The first investigation may take longer.
            </p>
          </div>
        </div>
      )}

      {result && (
        <div className="agent-response">
          <style>{`
            .agent-response .validation-summary {
              margin: 22px 0 26px;
              padding: 22px;
              border: 1px solid #e4eaf4;
              border-radius: 14px;
              background: #f7f9fd;
            }
            .agent-response .validation-summary-heading {
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              gap: 16px;
              margin-bottom: 20px;
            }
            .agent-response .validation-summary-heading h4 {
              margin: 0 0 6px;
            }
            .agent-response .validation-summary-heading p {
              margin: 0;
              color: #748198;
              font-size: 13px;
            }
            .agent-response .validation-metrics {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 12px;
            }
            .agent-response .validation-metric {
              display: flex;
              flex-direction: column;
              align-items: flex-start;
              gap: 7px;
              min-width: 0;
              padding: 13px;
              border: 1px solid #e8edf5;
              border-radius: 10px;
              background: #fff;
            }
            .agent-response .validation-metric span {
              color: #77849a;
              font-size: 12px;
            }
            .agent-response .validation-metric strong {
              color: #182b49;
              font-size: 14px;
              overflow-wrap: anywhere;
            }
            .agent-response .validation-message {
              margin: 16px 0 0;
              color: #68778e;
              font-size: 13px;
              line-height: 1.65;
            }
            .agent-response .ai-report-section {
              margin-top: 18px;
              padding: 20px 22px;
              border: 1px solid #e7ecf4;
              border-radius: 13px;
              background: #fff;
            }
            .agent-response .ai-report-section > h4 {
              margin: 0 0 14px;
              color: #172b4d;
            }
            .agent-response .ai-markdown {
              color: #58677f;
              font-size: 14px;
              line-height: 1.75;
              overflow-wrap: anywhere;
            }
            .agent-response .ai-markdown p {
              margin: 0 0 12px;
            }
            .agent-response .ai-markdown p:last-child {
              margin-bottom: 0;
            }
            .agent-response .ai-markdown h5 {
              margin: 16px 0 7px;
              color: #243b60;
              font-size: 14px;
            }
            .agent-response .ai-markdown h5:first-child {
              margin-top: 0;
            }
            .agent-response .ai-markdown ul,
            .agent-response .ai-markdown ol {
              margin: 8px 0 14px;
              padding-left: 22px;
            }
            .agent-response .ai-markdown li {
              margin: 5px 0;
              padding-left: 3px;
            }
            .agent-response .ai-markdown strong {
              color: #263d61;
            }
            .agent-response .ai-sources-section ul {
              margin: 0;
              padding-left: 22px;
              color: #58677f;
              line-height: 1.8;
            }
            .agent-response .evidence-list {
              display: grid;
              gap: 12px;
            }
            .agent-response .evidence-item {
              border: 1px solid #e7ecf4;
              border-radius: 10px;
              background: #fbfcfe;
              overflow: hidden;
            }
            .agent-response .evidence-item summary {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 14px;
              padding: 14px 16px;
              color: #243b60;
              cursor: pointer;
              font-size: 13px;
              font-weight: 600;
              list-style-position: inside;
            }
            .agent-response .evidence-item summary:hover {
              background: #f3f6fb;
            }
            .agent-response .evidence-meta {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 8px;
              color: #748198;
              font-size: 12px;
              font-weight: 500;
            }
            .agent-response .evidence-score {
              padding: 4px 8px;
              border-radius: 6px;
              background: #edf2fa;
              color: #344b70;
              white-space: nowrap;
              font-variant-numeric: tabular-nums;
            }
            .agent-response .evidence-content {
              margin: 0;
              padding: 14px 16px 16px;
              border-top: 1px solid #e7ecf4;
              color: #58677f;
              font-family: inherit;
              font-size: 13px;
              line-height: 1.7;
              white-space: pre-wrap;
              overflow-wrap: anywhere;
            }
            .agent-response .evidence-empty {
              margin: 0;
              color: #748198;
              font-size: 13px;
            }
            .agent-response .recommendation-evidence-list {
              display: grid;
              gap: 12px;
            }
            .agent-response .recommendation-evidence-item {
              padding: 15px 16px;
              border: 1px solid #e7ecf4;
              border-radius: 10px;
              background: #fbfcfe;
            }
            .agent-response .recommendation-evidence-heading {
              display: flex;
              align-items: flex-start;
              justify-content: space-between;
              gap: 12px;
              margin-bottom: 10px;
            }
            .agent-response .recommendation-evidence-heading strong {
              color: #243b60;
              font-size: 13px;
              line-height: 1.6;
            }
            .agent-response .evidence-status {
              flex: 0 0 auto;
              padding: 4px 8px;
              border-radius: 6px;
              font-size: 11px;
              font-weight: 700;
              text-transform: capitalize;
              white-space: nowrap;
            }
            .agent-response .evidence-status.supported {
              color: #176b45;
              background: #e8f6ee;
            }
            .agent-response .evidence-status.partially_supported {
              color: #8a5a08;
              background: #fff4d8;
            }
            .agent-response .evidence-status.no_matching_evidence_retrieved {
              color: #8b3a3a;
              background: #fdecec;
            }
            .agent-response .recommendation-evidence-source {
              margin-top: 9px;
              padding: 10px 12px;
              border-left: 3px solid #cbd7e8;
              border-radius: 5px;
              background: #fff;
            }
            .agent-response .recommendation-evidence-source small {
              display: block;
              margin-bottom: 5px;
              color: #748198;
              font-size: 11px;
            }
            .agent-response .recommendation-evidence-source p {
              margin: 0;
              color: #58677f;
              font-size: 13px;
              line-height: 1.65;
              white-space: pre-wrap;
              overflow-wrap: anywhere;
            }
            .agent-response .recommendation-evidence-empty {
              margin: 0;
              color: #748198;
              font-size: 13px;
              line-height: 1.6;
            }
            @media (max-width: 760px) {
              .agent-response .validation-metrics {
                grid-template-columns: repeat(2, minmax(0, 1fr));
              }
              .agent-response .ai-report-section {
                padding: 16px;
              }
            }
          `}</style>
          <div className="panel-header">
            <div>
              <strong>Investigation report · {result.shipment_id}</strong>
              <p>Generated by LogiPilot AI</p>
            </div>
            <span className="pill green">Completed</span>
          </div>

          <section className="validation-summary">
            <div className="validation-summary-heading">
              <div>
                <h4>Shipment validation</h4>
                <p>Calculated by Python using the shipment ETA and status</p>
              </div>
              <span
                className={`pill ${
                  result.severity === "High"
                    ? "red"
                    : result.severity === "Medium"
                      ? "yellow"
                      : result.validation_status === "not_overdue" ||
                          result.validation_status === "terminal_status"
                        ? "green"
                        : "yellow"
                }`}
              >
                {result.severity || "Not classified"}
              </span>
            </div>

            <div className="validation-metrics">
              <div className="validation-metric">
                <span>Shipment status</span>
                <strong>{result.shipment_status || "Unknown"}</strong>
              </div>
              <div className="validation-metric">
                <span>Overdue</span>
                <strong>
                  {result.validation_status === "unknown_eta" ||
                  result.validation_status === "invalid_eta"
                    ? "Unverified"
                    : result.validation_status === "terminal_status"
                      ? "No (terminal status)"
                      : result.validation_status === "overdue_status_unconfirmed"
                        ? "ETA passed; status unconfirmed"
                        : result.is_overdue === true
                          ? "Yes"
                          : result.is_overdue === false
                            ? "No"
                            : "Unverified"}
                </strong>
              </div>
              <div className="validation-metric">
                <span>Overdue duration</span>
                <strong>
                  {typeof result.overdue_hours === "number"
                    ? `${result.overdue_hours.toFixed(2)} hours`
                    : result.validation_status === "not_overdue"
                      ? "Not overdue"
                      : "Not available"}
                </strong>
              </div>
              <div className="validation-metric">
                <span>Validation status</span>
                <strong>{result.validation_status || "Unknown"}</strong>
              </div>
            </div>

            {result.estimated_delivery && (
              <p className="validation-message">
                <strong>Estimated delivery:</strong>{" "}
                {formatETA(result.estimated_delivery, result.shipment_status || "")}
              </p>
            )}

            {result.validation_message && (
              <p className="validation-message">{result.validation_status === "not_overdue"
                  ? "The estimated delivery time is still in the future. This shipment is currently on schedule."
                  : result.validation_status === "overdue"
                    ? `The shipment is overdue by ${typeof result.overdue_hours === "number" ? `${result.overdue_hours.toFixed(2)} hours` : "an unverified duration"}. Python has classified the delay as ${result.severity || "unclassified"}.`
                    : result.validation_status === "terminal_status"
                      ? `The shipment has a terminal status (${result.shipment_status}). It is not treated as an active overdue shipment.`
                      : result.validation_status === "overdue_status_unconfirmed"
                        ? "The ETA has passed, but the current shipment status is unconfirmed. Verify the status before escalating."
                        : "The ETA could not be verified. Overdue status cannot be confirmed."}</p>
            )}
          </section>

          <section className="ai-report-section">
            <h4>Root cause assessment</h4>
            <MarkdownContent content={result.root_cause} />
          </section>

          <section className="ai-report-section">
            <h4>Shipment analysis</h4>
            <MarkdownContent content={result.investigation} />
          </section>

          <section className="ai-report-section">
            <h4>Recommended actions</h4>
            <MarkdownContent
              content={result.recommended_actions}
              suppressLeadingHeading="Recommended actions"
            />
          </section>

          <section className="ai-report-section">
            <h4>Recommendation Evidence</h4>
            <p className="validation-message">
              Each recommendation is linked to the retrieved SOP passage that supports it.
              This is evidence traceability, not proof that the SOP passage caused the recommendation.
            </p>
            {result.recommendation_evidence && result.recommendation_evidence.length > 0 ? (
              <div className="recommendation-evidence-list">
                {result.recommendation_evidence.map((item, index) => {
                  const statusLabel = item.evidence_status.replace(/_/g, " ");
                  return (
                    <div className="recommendation-evidence-item" key={`${item.recommendation}-${index}`}>
                      <div className="recommendation-evidence-heading">
                        <strong>{item.recommendation}</strong>
                        <span className={`evidence-status ${item.evidence_status}`}>
                          {statusLabel}
                        </span>
                      </div>
                      {item.supporting_evidence?.length > 0 ? (
                        item.supporting_evidence.map((evidence, evidenceIndex) => (
                          <div
                            className="recommendation-evidence-source"
                            key={`${evidence.source}-${evidence.chunk_number}-${evidenceIndex}`}
                          >
                            <small>
                              {evidence.source} · Chunk {evidence.chunk_number} · Similarity:{" "}
                              {typeof evidence.similarity_score === "number"
                                ? evidence.similarity_score.toFixed(4)
                                : "Not available"}
                            </small>
                            <p>{evidence.excerpt}</p>
                          </div>
                        ))
                      ) : (
                        <p className="recommendation-evidence-empty">
                          No matching SOP passage was retrieved for this recommendation.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="recommendation-evidence-empty">
                Recommendation-level evidence is not available in this response. Confirm that the AI service
                is running the updated API version.
              </p>
            )}
          </section>

          <section className="ai-report-section ai-sources-section">
            <h4>Retrieved SOP sources</h4>
            {result.retrieved_sources?.length > 0 ? (
              <ul>
                {result.retrieved_sources.map((source) => (
                  <li key={source}>{source}</li>
                ))}
              </ul>
            ) : (
              <p>No SOP sources were returned.</p>
            )}
          </section>

          <section className="ai-report-section">
            <h4>Retrieved SOP Evidence</h4>
            <p className="validation-message">
              Exact knowledge-base excerpts returned by FAISS, with their retrieval similarity scores.
            </p>
            {result.retrieved_evidence && result.retrieved_evidence.length > 0 ? (
              <div className="evidence-list">
                {result.retrieved_evidence.map((evidence, index) => (
                  <details
                    className="evidence-item"
                    key={`${evidence.source}-${evidence.chunk_number}-${index}`}
                  >
                    <summary>
                      <span>
                        {evidence.source} · Chunk {evidence.chunk_number}
                      </span>
                      <span className="evidence-meta">
                        <span className="evidence-score">
                          Similarity: {typeof evidence.similarity_score === "number"
                            ? evidence.similarity_score.toFixed(4)
                            : "Not available"}
                        </span>
                      </span>
                    </summary>
                    <pre className="evidence-content">{evidence.content}</pre>
                  </details>
                ))}
              </div>
            ) : (
              <p className="evidence-empty">
                No detailed SOP evidence was returned. The service may be using an older response format.
              </p>
            )}
          </section>

          <p className="incident-date">
            AI recommendations are decision support only. Verify the cause with
            the carrier and obtain human approval before taking operational action.
          </p>
        </div>
      )}

      <div className="agent-status">
        <span className="status-dot online" />
        AI service connected · FastAPI · LangGraph · FAISS · Ollama
      </div>
    </section>
  );
}

// ==========================================
// REUSABLE STAT CARD
// ==========================================

function StatCard({
  title,
  value,
  icon,
  note,
}: {
  title: string;
  value: string;
  icon: ReactNode;
  note: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        {icon}
      </div>

      <h2>{value}</h2>
      <p>{note}</p>
    </div>
  );
}

export default App;
