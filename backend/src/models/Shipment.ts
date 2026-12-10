
import mongoose, { Schema, Document } from "mongoose";

export type ShipmentStatus =
  | "Pending"
  | "In Transit"
  | "Delayed"
  | "Delivered"
  | "Cancelled";

export interface IShipment extends Document {
  shipmentId: string;
  origin: string;
  destination: string;
  currentLocation: string;
  status: ShipmentStatus;
  estimatedDelivery?: Date | null;
  carrier: string;
  createdAt: Date;
  updatedAt: Date;
}

const shipmentSchema = new Schema<IShipment>(
  {
    shipmentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    origin: {
      type: String,
      required: true,
      trim: true,
    },
    destination: {
      type: String,
      required: true,
      trim: true,
    },
    currentLocation: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: [
        "Pending",
        "In Transit",
        "Delayed",
        "Delivered",
        "Cancelled",
      ],
      default: "Pending",
    },
    estimatedDelivery: {
      type: Date,
      required: false,
      default: null,
    },
    carrier: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

const Shipment = mongoose.model<IShipment>(
  "Shipment",
  shipmentSchema
);

export default Shipment;
