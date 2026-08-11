import apiClient from "./apiClient";
import { attendanceReportData } from "../mock/attendanceReportData";

const attendanceService = {
  getAttendanceAdmin() {
    return apiClient.get("/attendance/admin");
  },
  getAttendanceEmployee() {
    return apiClient.get("/attendance/employee");
  },
  getAttendanceReport() {
    return Promise.resolve(attendanceReportData);
  },
};

export default attendanceService;
