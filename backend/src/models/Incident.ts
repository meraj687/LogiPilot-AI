
import mongoose, { Schema, Document } from "mongoose";

export type IncidentSeverity = "Low" | "Medium" | "High";

export type IncidentStatus = "Open" | "Resolved";

export interface IIncident extends Document {
  incidentId: string;
  shipmentId: string;
  issue: string;
  severity: IncidentSeverity;
  description: string;
  status: IncidentStatus;
  detectedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const incidentSchema = new Schema<IIncident>(
  {
    incidentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    shipmentId: {
      type: String,
      required: true,
      trim: true,
    },

    issue: {
      type: String,
      required: true,
      trim: true,
    },

    severity: {
      type: String,
      enum: ["Low", "Medium", "High"],
      default: "Medium",
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: ["Open", "Resolved"],
      default: "Open",
    },

    detectedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent multiple OPEN incidents for the same shipment.
// A resolved incident does not prevent a future incident.
incidentSchema.index(
  { shipmentId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "Open" },
  }
);

const Incident = mongoose.model<IIncident>(
  "Incident",
  incidentSchema
);

export default Incident;
