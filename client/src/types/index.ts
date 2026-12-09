export type UserRole = 'guest' | 'staff' | 'housekeeper' | 'admin';

export interface OperationsAccount {
  _id: string;
  name: string;
  email: string;
  role: 'housekeeper' | 'staff';
  createdAt: string;
}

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
  promoCode?: string;
  discountAmount?: number;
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
  promoCode?: string;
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

export interface RoomChecklist {
  linensChanged: boolean;
  bathroomSanitized: boolean;
  towelsReplenished: boolean;
  minibarRestocked: boolean;
}

export interface RoomActivityEntry {
  action: string;
  detail: string;
  actorName: string;
  createdAt: string;
}

export type CrewDepartment = 'Housekeeping' | 'Maintenance' | 'Inspection';
export type CrewShift = 'Morning' | 'Afternoon' | 'Night';

export interface CrewMember {
  _id: string;
  name: string;
  department: CrewDepartment;
  shift: CrewShift;
  phone: string;
  isActive: boolean;
  activeRoomsCount?: number;
  activeTicketsCount?: number;
}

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
  assignedCrewId?: {
    _id: string;
    name: string;
    department: CrewDepartment;
    shift: CrewShift;
  } | null;
  assignedTo: string;
  notes: string;
  currentReservationId?: {
    _id: string;
    reservationReference: string;
    status: ReservationStatus;
    checkIn: string;
    checkOut: string;
  } | null;
  checklist?: RoomChecklist;
  activityLog?: RoomActivityEntry[];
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
  occupied?: number;
  openMaintenanceCount?: number;
  lowStockSuppliesCount?: number;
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

export type MaintenanceCategory =
  | 'HVAC / AC'
  | 'Plumbing'
  | 'Electrical'
  | 'Lock & Security'
  | 'Furniture'
  | 'Other';
export type MaintenanceSeverity = 'Minor' | 'Critical';
export type MaintenanceStatus = 'Open' | 'In Progress' | 'Resolved';

export interface MaintenanceTicket {
  _id: string;
  roomUnitId: {
    _id: string;
    roomNumber: string;
    floor: number;
    status: HousekeepingStatus;
  };
  roomNumber: string;
  title: string;
  description: string;
  category: MaintenanceCategory;
  severity: MaintenanceSeverity;
  status: MaintenanceStatus;
  assignedCrewId?: {
    _id: string;
    name: string;
    department: CrewDepartment;
    shift: CrewShift;
  } | null;
  assignedTo: string;
  reportedByName: string;
  resolutionNotes: string;
  resolvedAt?: string | null;
  createdAt: string;
}

export type SupplyCategory = 'Linens' | 'Amenities' | 'Minibar' | 'Maintenance';

export interface SupplyItem {
  _id: string;
  name: string;
  category: SupplyCategory;
  quantity: number;
  minThreshold: number;
  unit: string;
  lastRestockedAt?: string | null;
}

export type PromoDiscountType = 'percentage' | 'fixed';

export interface PromoCodeItem {
  _id: string;
  code: string;
  description: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minNights: number;
  minSubtotal: number;
  maxRedemptions: number | null;
  usedCount: number;
  validFrom?: string | null;
  validUntil?: string | null;
  isActive: boolean;
  isPublicFeatured: boolean;
  createdAt?: string;
}

export interface PromoValidationResult {
  code: string;
  description: string;
  discountType: PromoDiscountType;
  discountValue: number;
  subtotal: number;
  discountAmount: number;
  finalTotal: number;
}


