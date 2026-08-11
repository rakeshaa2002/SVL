import api from "../utils/api";

export async function getSystemNotifications() {
  const response = await api.get("/api/v1/system-notifications");
  return Array.isArray(response?.data) ? response.data : [];
}

export async function getUnreadSystemNotifications() {
  const response = await api.get("/api/v1/system-notifications/unread");
  return Array.isArray(response?.data) ? response.data : [];
}

export async function markSystemNotificationRead(id) {
  const response = await api.patch(`/api/v1/system-notifications/${id}/read`);
  return response?.data || null;
}

export async function markAllSystemNotificationsRead() {
  const response = await api.post("/api/v1/system-notifications/read-all");
  return response?.data || null;
}
