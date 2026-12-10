"""LogiPilot AI - Streamlit demo.

Reuses the LangGraph investigation agent in ai-service/. Shipments and
incidents are sample data held per browser session, so no database is needed.
"""

import sys
from datetime import datetime, time, timedelta, timezone
from pathlib import Path

import streamlit as st

sys.path.insert(0, str(Path(__file__).resolve().parent / "ai-service"))

STATUSES = ["Pending", "In Transit", "Delayed", "Delivered", "Cancelled"]
CLOSED = {"Delivered", "Cancelled"}

st.set_page_config(page_title="LogiPilot AI", page_icon="🚚", layout="wide")


@st.cache_resource(show_spinner="Loading the AI agent (first run takes a minute)...")
def load_agent():
    from app.graph import run_investigation

    return run_investigation


def now():
    return datetime.now(timezone.utc).replace(second=0, microsecond=0)


def sample_shipments():
    rows = [
        ("SHIP-1001", "Berlin", "Hamburg", "Magdeburg", "In Transit", -40, "DHL"),
        ("SHIP-1002", "Munich", "Frankfurt", "Nuremberg", "In Transit", -6, "DB Schenker"),
        ("SHIP-1003", "Cologne", "Leipzig", "Kassel", "In Transit", 30, "UPS"),
        ("SHIP-1004", "Stuttgart", "Dresden", "Stuttgart", "Pending", 72, "FedEx"),
        ("SHIP-1005", "Bremen", "Hanover", "Hanover", "Delivered", -20, "DHL"),
    ]
    keys = ["id", "origin", "destination", "location", "status", "eta", "carrier"]
    shipments = {}
    for row in rows:
        shipment = dict(zip(keys, row))
        shipment["eta"] = now() + timedelta(hours=shipment["eta"])
        shipments[shipment["id"]] = shipment
    return shipments


if "shipments" not in st.session_state:
    st.session_state.shipments = sample_shipments()
    st.session_state.incidents = []

shipments = st.session_state.shipments
incidents = st.session_state.incidents


def detect_delays():
    """Open one incident for each overdue, still-active shipment."""
    created = 0
    for s in shipments.values():
        if s["status"] in CLOSED or s["eta"] >= now():
            continue
        s["status"] = "Delayed"
        # One incident per missed ETA, so a resolved incident stays resolved.
        if any(i["shipment"] == s["id"] and i["eta"] == s["eta"] for i in incidents):
            continue
        hours = int((now() - s["eta"]).total_seconds() // 3600)
        incidents.append(
            {
                "id": f"INC-{len(incidents) + 1:03d}",
                "shipment": s["id"],
                "eta": s["eta"],
                "severity": "High" if hours > 24 else "Medium",
                "description": f"{s['id']} is about {hours} hours overdue. "
                f"Current location: {s['location']}.",
                "status": "Open",
            }
        )
        created += 1
    return created


def metric_row(items):
    """Metric cards that wrap to fit the screen (two per row on a phone)."""
    with st.container(horizontal=True):
        for label, value in items:
            st.metric(label, value, border=True, width=140)


def overview():
    st.title("🚚 LogiPilot AI")
    st.write(
        "An AI logistics operations assistant: track shipments, detect delays and "
        "get recommendations backed by standard operating procedures (SOPs)."
    )
    values = list(shipments.values())
    metric_row(
        [
            ("Total shipments", len(values)),
            ("In transit", sum(s["status"] == "In Transit" for s in values)),
            ("Delayed", sum(s["status"] == "Delayed" for s in values)),
            ("Open incidents", sum(i["status"] == "Open" for i in incidents)),
        ]
    )
    st.info(
        "Try it: run delay detection on the **Incidents** page, then investigate "
        "SHIP-1001 on the **AI Agent** page."
    )
    st.caption("Demo with sample data. Your changes are visible only to you.")


def shipments_page():
    st.title("Shipments")
    st.dataframe(
        [
            {
                "ID": s["id"],
                "Route": f"{s['origin']} → {s['destination']}",
                "Current location": s["location"],
                "ETA (UTC)": s["eta"].strftime("%d %b %Y %H:%M"),
                "Status": s["status"],
                "Carrier": s["carrier"],
            }
            for s in shipments.values()
        ],
        hide_index=True,
    )

    add, edit = st.tabs(["Add shipment", "Update or delete"])

    with add, st.form("add", clear_on_submit=True):
        sid = st.text_input("Shipment ID").strip()
        origin = st.text_input("Origin").strip()
        destination = st.text_input("Destination").strip()
        location = st.text_input("Current location").strip()
        carrier = st.text_input("Carrier").strip()
        status = st.selectbox("Status", STATUSES)
        day = st.date_input("Estimated delivery date", now().date() + timedelta(days=2))
        clock = st.time_input("Estimated delivery time (UTC)", time(12, 0))
        if st.form_submit_button("Save shipment"):
            if not all([sid, origin, destination, location, carrier]):
                st.error("Please fill in every field.")
            elif sid in shipments:
                st.error("That shipment ID already exists.")
            else:
                shipments[sid] = {
                    "id": sid,
                    "origin": origin,
                    "destination": destination,
                    "location": location,
                    "status": status,
                    "eta": datetime.combine(day, clock, timezone.utc),
                    "carrier": carrier,
                }
                st.rerun()

    with edit:
        if not shipments:
            st.write("No shipments yet.")
            return
        sid = st.selectbox("Shipment", list(shipments))
        s = shipments[sid]
        status = st.selectbox(
            "New status", STATUSES, index=STATUSES.index(s["status"]), key=f"st-{sid}"
        )
        location = st.text_input("New location", s["location"], key=f"loc-{sid}")
        left, right = st.columns(2)
        if left.button("Update"):
            s.update(status=status, location=location.strip() or s["location"])
            st.rerun()
        if right.button("Delete"):
            del shipments[sid]
            st.rerun()


def incidents_page():
    st.title("Incidents")
    if st.button("Run delay detection", type="primary"):
        st.success(f"Detection complete: {detect_delays()} new incident(s).")
    if not incidents:
        st.write("No incidents yet.")
    for incident in reversed(incidents):
        with st.container(border=True):
            st.markdown(
                f"**{incident['id']} · {incident['shipment']}** · "
                f"{incident['severity']} priority · {incident['status']}"
            )
            st.write(incident["description"])
            if incident["status"] == "Open" and st.button("Resolve", key=incident["id"]):
                incident["status"] = "Resolved"
                st.rerun()


def agent_page():
    st.title("AI Investigation Agent")
    st.caption("LangGraph workflow · FAISS retrieval over logistics SOPs")
    if not shipments:
        st.write("Add a shipment first.")
        return
    sid = st.selectbox("Shipment", list(shipments))
    if not st.button("Investigate", type="primary"):
        return

    s = shipments[sid]
    description = (
        f"Shipment {sid} travels from {s['origin']} to {s['destination']}. "
        f"Carrier: {s['carrier']}. Current status: {s['status']}. "
        f"Estimated delivery: {s['eta'].isoformat()}. "
        f"Current location: {s['location']}."
    )
    issue = (
        "Delivery delay" if s["status"] == "Delayed" else f"Shipment status: {s['status']}"
    )
    run_investigation = load_agent()
    with st.spinner("Investigating..."):
        result = run_investigation(sid, issue, description, s["location"])

    hours = result["overdue_hours"]
    severity = result["severity"]
    metric_row(
        [
            ("Overdue", "Yes" if result["is_overdue"] else "No"),
            ("Hours overdue", f"{hours:.1f}" if hours is not None else "-"),
            ("Severity", "N/A" if severity == "Not applicable" else severity),
        ]
    )

    st.subheader("Root cause assessment")
    st.markdown(result["root_cause"])

    # The hosted demo has no Ollama server, so hide the "LLM unavailable" notice.
    analysis = result["shipment_analysis"]
    if "Llama 3.2 assessment is currently unavailable" in analysis:
        analysis = analysis.split("### Llama 3.2 operational interpretation")[0]
    st.subheader("Shipment analysis")
    st.markdown(analysis)

    st.markdown(result["recommendations"])

    st.subheader("Supporting SOP evidence")
    for item in result["retrieved_evidence"]:
        label = f"{item['source']} · similarity {item['similarity_score']:.2f}"
        with st.expander(label):
            st.text(item["content"])


st.navigation(
    [
        st.Page(overview, title="Overview", icon="📊"),
        st.Page(shipments_page, title="Shipments", icon="📦"),
        st.Page(incidents_page, title="Incidents", icon="⚠️"),
        st.Page(agent_page, title="AI Agent", icon="🤖"),
    ]
).run()
