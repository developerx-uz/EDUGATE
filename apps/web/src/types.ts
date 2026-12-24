export type UserRole = 'SUPERADMIN' | 'MINISTRY_VIEWER' | 'SCHOOL_ADMIN' | 'TEACHER'
export type PortalMode = 'admin' | 'edu' | 'school' | 'teacher'

export interface User {
  id: string
  username: string
  email?: string | null
  full_name?: string | null
  role: UserRole
  school_id?: string | null
  school_name?: string | null
  teacher_id?: string | null
  assigned_class?: string | null
  is_superadmin?: boolean
  two_factor_enabled?: boolean
}

export interface UserSessionItem {
  id: string
  ip_address: string
  user_agent: string
  created_at: string
  is_current: boolean
}

export interface DashboardStats {
  schools_count: number
  students_count: number
  teachers_count?: number
  boys_count: number
  girls_count: number
  devices_count: number
  online_devices_count: number
  today_entries: number
  today_lates: number
  today_early_leaves: number
  today_absents?: number
  attendance_rate?: number
}

export interface WeeklyStatPoint {
  date?: string
  day?: string
  label?: string
  on_time?: number
  late?: number
  entries?: number
  present?: number
  absent?: number
  attendance_rate?: number
}

export interface School {
  id: string
  name: string
  code: string
  address?: string | null
  phone?: string | null
  students_count?: number
  teachers_count?: number
  present_today_count?: number
  classes_count?: number
  devices_count?: number
  online_devices_count?: number
  attendance_rate?: number
  admin_username?: string | null
}

export interface Student {
  id: string
  school_id: string
  school_name?: string | null
  first_name: string
  last_name: string
  full_name?: string
  student_code: string
  class_name: string
  gender?: string | null
  rfid_card_id?: string | null
  pinfl?: string | null
  photo_path?: string | null
  face_encoding?: string | null
  has_face_encoding?: boolean
  is_active: boolean
}

export interface Device {
  id: string
  school_id: string
  school_name?: string | null
  name: string
  device_token: string
  device_type: 'AI_CAMERA' | 'TURNSTILE' | 'EDGE_BOX' | 'MANUAL_APP'
  direction: 'IN' | 'OUT' | 'BIDIRECTIONAL'
  ip_address?: string | null
  location_description?: string | null
  is_active: boolean
  is_online: boolean
  last_heartbeat?: string | null
}

export interface DailyAttendanceRow {
  student_id: string
  student_code: string
  student_name: string
  class_name: string
  school_id: string
  school_name?: string | null
  entry_time?: string | null
  exit_time?: string | null
  entry_status: 'ON_TIME' | 'LATE' | 'ABSENT' | 'DAY_OFF'
  exit_status?: 'ON_TIME' | 'EARLY_LEAVE' | null
  entry_device?: string | null
  exit_device?: string | null
  snapshot_path?: string | null
  has_face_encoding: boolean
}

export interface DailyAttendanceSummary {
  date: string
  is_day_off?: boolean
  day_off_reason?: string | null
  total_students: number
  present_count: number
  on_time_count: number
  late_count: number
  exited_count: number
  early_leave_count: number
  absent_count: number
  attendance_rate: number
  rows: DailyAttendanceRow[]
}

export interface AttendanceLog {
  id: string
  student_id: string
  student_name: string
  student_code?: string | null
  school_id?: string | null
  school_name?: string | null
  device_name?: string | null
  class_name: string
  event_type: 'ENTRY' | 'EXIT'
  status: 'ON_TIME' | 'LATE' | 'EARLY_LEAVE'
  event_time: string
  confidence: number
  snapshot_path?: string | null
  is_notified: boolean
}

export interface SystemSettings {
  school_start_time: string
  late_threshold_minutes: number
  school_end_time: string
  debounce_minutes: number
  language: string
  admin_chat_id?: string | null
  notify_late: boolean
  notify_entry: boolean
  notify_exit: boolean
}

export interface NotificationItem {
  id?: string
  type: string
  title?: string
  message: string
  time?: string
  created_at?: string
}

export interface AuditLogItem {
  id: string
  username?: string
  action: string
  target_type?: string
  details?: string
  created_at: string
}

export interface Teacher {
  id: string
  school_id: string
  school_name?: string | null
  first_name: string
  last_name: string
  full_name?: string
  phone_number?: string | null
  subject?: string | null
  class_name?: string | null
  is_active: boolean
  created_at?: string
}

export interface TeacherAccount {
  has_account: boolean
  teacher_id: string
  user_id?: string
  username?: string
  full_name?: string | null
  is_active?: boolean
}

export interface SchoolAccount {
  has_account: boolean
  school_id: string
  user_id?: string
  username?: string
  full_name?: string | null
  is_active?: boolean
}

export interface SystemHealth {
  status: string
  version?: string
  database?: {
    connected: boolean
    engine?: string
  }
  redis?: {
    connected: boolean
  }
}

export interface SchoolClassSummary {
  class_name: string
  students_count: number
  boys_count?: number
  girls_count?: number
  teacher_name?: string | null
  present_count?: number
  attendance_rate?: number
}

export interface ClassSchedule {
  id: string
  school_id: string
  class_name: string
  shift_name: string
  school_start_time: string
  school_end_time: string
  late_threshold_minutes: number
}

export interface Holiday {
  id: string
  school_id?: string | null
  date_str: string
  title: string
  holiday_type: 'STATE_HOLIDAY' | 'BREAK' | 'CLOSURE'
}

export interface AnnouncementItem {
  id: string
  sender_name: string
  sender_role: string
  target_scope: 'ALL' | 'SCHOOLS' | 'TEACHERS' | 'SCHOOL'
  school_id?: string | null
  school_name?: string | null
  title: string
  body: string
  created_at: string
}

export interface SupportTicketItem {
  id: string
  sender_name: string
  sender_role: string
  school_id?: string | null
  school_name?: string | null
  subject: string
  message: string
  status: 'OPEN' | 'ANSWERED' | 'CLOSED'
  reply_text?: string | null
  replied_by?: string | null
  created_at: string
  updated_at: string
}
