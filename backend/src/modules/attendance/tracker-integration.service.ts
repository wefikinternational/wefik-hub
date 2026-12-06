import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TrackerIntegrationService {
  private readonly logger = new Logger(TrackerIntegrationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Asynchronously fetches data from the external Tracker API 
   * and saves it to the TrackerAttendance schema.
   */
  async syncTrackerAttendance(
    employeeId: string,
    orgId: string,
    attendanceDate: Date,
    checkInTime: Date,
    checkOutTime: Date
  ): Promise<void> {
    // Only configured deployments sync: without both settings nothing is sent anywhere
    // (no built-in default server, so employee data never leaves by accident).
    const trackerApiUrl = process.env.TRACKER_API_URL;
    const trackerToken = process.env.TRACKER_API_TOKEN;
    if (!trackerApiUrl || !trackerToken) return;
    try {
      // 1. Fetch the employee's email
      const employee = await this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: { email: true }
      });

      if (!employee || !employee.email) {
        this.logger.warn(`No email found for employee ${employeeId}. Cannot sync with Tracker.`);
        return;
      }

      const payload = {
        email: employee.email,
        sessionStart: checkInTime.toISOString(),
        sessionEnd: checkOutTime.toISOString(),
        token: trackerToken
      };

      this.logger.log(`Syncing tracker data for ${payload.email} for shift starting ${payload.sessionStart}`);
      // 2. Call the external tracker API
      
      const response = await fetch(trackerApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        this.logger.error(`External Tracker API returned status ${response.status}`);
        // Read response body safely for debugging
        const errBody = await response.text().catch(() => 'No response body');
        this.logger.error(`Tracker API Error: ${errBody}`);
        return;
      }

      const responseData = await response.json();
      
      // Assume the API returns { totalMinutes: number, idleMinutes: number, trackerUserId?: string }
      // Never trust more minutes than the punch window allows.
      const windowMin = checkInTime && checkOutTime
        ? Math.max(0, Math.floor((new Date(checkOutTime).getTime() - new Date(checkInTime).getTime()) / 60000))
        : 1440;
      const clamp = (v: any) => Math.max(0, Math.min(Math.floor(Number(v) || 0), windowMin, 1440));
      const totalMinutes = clamp(responseData.totalMinutes);
      const idleMinutes = clamp(responseData.idleMinutes);
      const trackerUserId = responseData.trackerUserId || null;

      // 3. Save into TrackerAttendance schema
      await this.prisma.trackerAttendance.upsert({
        where: {
          employeeId_date: {
            employeeId,
            date: attendanceDate, // The logical shift date
          }
        },
        create: {
          employeeId,
          orgId,
          date: attendanceDate,
          totalMinutes,
          idleMinutes,
          firstPunchIn: checkInTime,
          lastPunchOut: checkOutTime,
          trackerSource: 'watchme',
          trackerUserId,
        },
        update: {
          totalMinutes,
          idleMinutes,
          firstPunchIn: checkInTime,
          lastPunchOut: checkOutTime,
          trackerSource: 'watchme',
          trackerUserId: trackerUserId || undefined,
        }
      });

      this.logger.log(`Successfully synced tracker attendance for ${employee.email} on ${attendanceDate.toISOString()}`);

    } catch (error) {
      this.logger.error(`Failed to sync tracker attendance for employee ${employeeId}: ${(error as Error).message}`, (error as Error).stack);
    }
  }
}
