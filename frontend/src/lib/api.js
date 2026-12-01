
import { supabase } from "./supabase";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

async function apiRequest(endpoint, options = {}) {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) throw error;

  if (!session?.access_token) {
    throw new Error("Please log in again.");
  }

  let response;
  try {
    response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...options.headers,
    },
    });
  } catch {
    throw new Error(`Could not reach AutoCare API at ${API_URL}. Check that the backend is running.`);
  }

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = result.detail;
    throw new Error(typeof detail === "string" ? detail : detail?.message || "API request failed");
  }

  return result;
}

export const getVehicles = () => apiRequest("/api/vehicles");

export const getReminders = () => apiRequest("/api/reminders");

export const createVehicle = (vehicle) =>
  apiRequest("/api/vehicles", {
    method: "POST",
    body: JSON.stringify(vehicle),
  });
export const getServiceRecords = () =>
  apiRequest("/api/service-records");

export const createServiceRecord = (record) =>
  apiRequest("/api/service-records", {
    method: "POST",
    body: JSON.stringify(record),
  });
export const markReminderCompleted = (id) =>
  apiRequest(`/api/reminders/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      is_completed: true,
    }),
  });

export const askMaintenanceAdvice = (question, vehicle) =>
  apiRequest("/api/ai/maintenance-advice", {
    method: "POST",
    body: JSON.stringify({
      vehicle_name: vehicle.name,
      brand: vehicle.brand || vehicle.name,
      model: vehicle.model || vehicle.name,
      year: Number(vehicle.year) || new Date().getFullYear(),
      fuel_type: vehicle.fuel_type || "Not specified",
      current_km: Number(vehicle.current_km || 0),
      question,
    }),
  });
