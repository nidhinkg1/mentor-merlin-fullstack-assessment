import { Request, Response, NextFunction } from 'express';
import { Reservation } from '../models/Reservation.js';
import { RoomType } from '../models/RoomType.js';

export const getExecutiveAnalytics = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setUTCHours(0, 0, 0, 0);
    fourteenDaysAgo.setUTCDate(fourteenDaysAgo.getUTCDate() - 13);

    const [

      activeRooms,
      checkedInReservations,
      statusAgg,
      roomAgg,
      stayAgg,
      dailyAgg,
    ] = await Promise.all([
      RoomType.find({ isActive: true }).select('name totalInventory'),
      Reservation.find({ status: 'Checked-in' }).select('roomCount'),
      Reservation.aggregate<{
        _id: string;
        count: number;
        amount: number;
      }>([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amount: { $sum: '$totalAmount' },
          },
        },
      ]),
      Reservation.aggregate<{
        _id: string;
        bookingsCount: number;
        roomsBooked: number;
        revenue: number;
      }>([
        { $match: { status: { $ne: 'Cancelled' } } },
        {
          $group: {
            _id: '$roomTypeId',
            bookingsCount: { $sum: 1 },
            roomsBooked: { $sum: '$roomCount' },
            revenue: { $sum: '$totalAmount' },
          },
        },
        {
          $lookup: {
            from: 'roomtypes',
            localField: '_id',
            foreignField: '_id',
            as: 'roomType',
          },
        },
        {
          $project: {
            roomTypeId: { $toString: '$_id' },
            name: { $ifNull: [{ $arrayElemAt: ['$roomType.name', 0] }, 'Room Category'] },
            bookingsCount: 1,
            roomsBooked: 1,
            revenue: 1,
          },
        },
        { $sort: { revenue: -1 } },
      ]),
      Reservation.aggregate<{
        avgNights: number;
      }>([
        { $match: { status: { $ne: 'Cancelled' } } },
        {
          $project: {
            nights: {
              $divide: [{ $subtract: ['$checkOut', '$checkIn'] }, 86400000],
            },
          },
        },
        {
          $group: {
            _id: null,
            avgNights: { $avg: '$nights' },
          },
        },
      ]),
      Reservation.aggregate<{
        _id: string;
        bookings: number;
        revenue: number;
      }>([
        {
          $match: {
            createdAt: { $gte: fourteenDaysAgo },
            status: { $ne: 'Cancelled' },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' },
            },
            bookings: { $sum: 1 },
            revenue: { $sum: '$totalAmount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const totalRoomInventory = activeRooms.reduce((sum, r) => sum + r.totalInventory, 0);
    const occupiedRooms = checkedInReservations.reduce((sum, r) => sum + r.roomCount, 0);
    const occupancyRate =
      totalRoomInventory > 0 ? Math.round((occupiedRooms / totalRoomInventory) * 1000) / 10 : 0;

    let totalRevenue = 0;
    let realizedRevenue = 0;
    let cancelledRevenue = 0;
    let totalBookings = 0;

    const statusBreakdown = statusAgg.map((row) => {
      if (row._id === 'Cancelled') {
        cancelledRevenue += row.amount;
      } else {
        totalRevenue += row.amount;
        totalBookings += row.count;
      }
      if (row._id === 'Checked-in' || row._id === 'Checked-out') {
        realizedRevenue += row.amount;
      }
      return {
        status: row._id,
        count: row.count,
        amount: Math.round(row.amount * 100) / 100,
      };
    });

    const dailyMap = new Map(dailyAgg.map((d) => [d._id, d]));
    const dailyTrend: Array<{ date: string; bookings: number; revenue: number }> = [];
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(fourteenDaysAgo);
      d.setUTCDate(fourteenDaysAgo.getUTCDate() + i);
      const key = d.toISOString().split('T')[0] as string;
      const entry = dailyMap.get(key);
      dailyTrend.push({
        date: key,
        bookings: entry?.bookings || 0,
        revenue: Math.round((entry?.revenue || 0) * 100) / 100,
      });
    }

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalRevenue: Math.round(totalRevenue * 100) / 100,
          realizedRevenue: Math.round(realizedRevenue * 100) / 100,
          cancelledRevenue: Math.round(cancelledRevenue * 100) / 100,
          totalBookings,
          averageBookingValue: totalBookings > 0 ? Math.round(totalRevenue / totalBookings) : 0,
          averageStayNights: stayAgg[0] ? Math.round(stayAgg[0].avgNights * 10) / 10 : 0,
          occupancyRate,
        },
        revenueByRoomType: roomAgg,
        statusBreakdown,
        dailyTrend,
      },
    });
  } catch (error) {
    next(error);
  }
};
