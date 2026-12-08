export type UserRole = 'guest' | 'staff' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  token?: string;
  user?: User;
}

export interface RoomType {
  _id: string;
  name: string;
  description: string;
  capacity: number;
  pricePerNight: number;
  totalInventory: number;
  facilities: string[];
  isActive: boolean;
  imageUrl?: string;
}

export interface CreateRoomInput {
  name: string;
  description: string;
  capacity: number;
  pricePerNight: number;
  totalInventory: number;
  facilities: string[];
  isActive?: boolean;
  imageUrl?: string;
}

export interface UpdateRoomInput {
  name?: string;
  description?: string;
  capacity?: number;
  pricePerNight?: number;
  totalInventory?: number;
  facilities?: string[];
  isActive?: boolean;
  imageUrl?: string;
}

export type ReservationStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Checked-in'
  | 'Checked-out'
  | 'Cancelled';

export interface Reservation {
  _id: string;
  reservationReference: string;
  guestId: {
    _id: string;
    name: string;
    email: string;
  };
  roomTypeId: {
    _id: string;
    name: string;
    capacity: number;
    pricePerNight?: number;
    facilities?: string[];
  };
  checkIn: string;
  checkOut: string;
  roomCount: number;
  guestCount: number;
  pricePerNightSnapshot: number;
  totalAmount: number;
  status: ReservationStatus;
  specialRequests?: string;
  createdAt: string;
}

export interface AvailableRoomResult {
  roomType: RoomType;
  availableCount: number;
  nights: number;
  pricePerNight: number;
  totalAmount: number;
}

export interface AvailabilitySearchResponse {
  success: boolean;
  dateRange: {
    checkIn: string;
    checkOut: string;
    nights: number;
  };
  searchParams: {
    guestCount: number;
    roomCount: number;
  };
  data: AvailableRoomResult[];
  count: number;
}

export interface CreateBookingRequest {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  roomCount: number;
  guestCount: number;
  specialRequests?: string;
}

export interface DashboardStats {
  totalRoomInventory: number;
  occupiedRooms: number;
  availableRooms: number;
  todayArrivalsCount: number;
  todayDeparturesCount: number;
  pendingReservationsCount: number;
  occupancyRate: number;
  businessDate: string;
}

export interface PaginationMetadata {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: PaginationMetadata;
}

export interface RoomRatingSummary {
  averageRating: number;
  reviewCount: number;
}

export interface RoomReview {
  _id: string;
  reservationId: string;
  guestId: {
    _id: string;
    name: string;
  } | string;
  roomTypeId: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ExecutiveAnalyticsData {
  summary: {
    totalRevenue: number;
    realizedRevenue: number;
    cancelledRevenue: number;
    totalBookings: number;
    averageBookingValue: number;
    averageStayNights: number;
    occupancyRate: number;
  };
  revenueByRoomType: Array<{
    roomTypeId: string;
    name: string;
    bookingsCount: number;
    roomsBooked: number;
    revenue: number;
  }>;
  statusBreakdown: Array<{
    status: string;
    count: number;
    amount: number;
  }>;
  dailyTrend: Array<{
    date: string;
    bookings: number;
    revenue: number;
  }>;
}

export type HousekeepingStatus = 'Clean' | 'Dirty' | 'Inspecting' | 'Out of Order';
export type HousekeepingPriority = 'Normal' | 'Urgent Turnover';

export interface RoomUnit {
  _id: string;
  roomNumber: string;
  roomTypeId: {
    _id: string;
    name: string;
    capacity: number;
    pricePerNight: number;
  };
  floor: number;
  status: HousekeepingStatus;
  priority: HousekeepingPriority;
  assignedTo: string;
  notes: string;
  lastCleanedAt?: string | null;
  updatedAt?: string;
}

export interface HousekeepingSummary {
  totalUnits: number;
  clean: number;
  dirty: number;
  inspecting: number;
  outOfOrder: number;
  urgent: number;
}

export interface HousekeepingBoardData {
  units: RoomUnit[];
  summary: HousekeepingSummary;
  roomTypes: Array<{
    _id: string;
    name: string;
    totalInventory: number;
  }>;
}


