import { beforeEach, describe, expect, it } from '@jest/globals';
import { ClockService, todayDate } from './clock.service';

/** Just enough of Prisma for these tables: equality, lt, gt, in, not null and increment. */
function table(rows: any[]) {
  const fits = (r: any, where: any = {}): boolean => Object.entries(where).every(([k, v]: any) => {
    if (k === 'OR') return v.some((w: any) => fits(r, w));
    const x = r[k] ?? null;
    if (v === undefined) return true;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('in' in v) return v.in.includes(x);
      if ('not' in v) return x !== v.not;
      if ('lt' in v) return x < v.lt;
      return true;
    }
    return v instanceof Date ? +x === +v : x === v;
  });
  const apply = (r: any, data: any) => { for (const [k, v] of Object.entries<any>(data)) r[k] = v && typeof v === 'object' && 'increment' in v ? r[k] + v.increment : v; return r; };
  let n = 0;
  return {
    rows,
    findMany: async ({ where }: any = {}) => rows.filter((r) => fits(r, where)).reverse(),
    findFirst: async ({ where }: any = {}) => rows.filter((r) => fits(r, where)).reverse()[0] ?? null,
    findUnique: async ({ where }: any) => rows.find((r) => fits(r, where)) ?? null,
    create: async ({ data }: any) => { const r = { id: `n${++n}`, attempts: 0, createdAt: new Date(), ...data }; rows.push(r); return r; },
    update: async ({ where, data }: any) => apply(rows.find((r) => fits(r, where)), data),
    updateMany: async ({ where, data }: any) => { const hit = rows.filter((r) => fits(r, where)); hit.forEach((r) => apply(r, data)); return { count: hit.length }; },
  };
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000)]);
const hr = { id: 'u-hr', role: 'HR_MANAGER', employeeId: 'aditi' };

let db: any, svc: ClockService, calls: any[], files: Map<string, Buffer>, notes: any[], failCheckIn: boolean, connected: boolean, failDelete: boolean, failUpload: boolean;
beforeEach(() => {
  calls = []; files = new Map(); notes = []; failCheckIn = false; connected = true; failDelete = false; failUpload = false;
  db = {
    employee: table([
      { id: 'asha', orgId: 'o', userId: 'u-asha', firstName: 'Asha', lastName: 'Roy', status: 'ACTIVE', employmentType: 'INTERN', departmentId: null, reportsToId: 'tara' },
      { id: 'aditi', orgId: 'o', userId: 'u-hr', firstName: 'Aditi', status: 'ACTIVE', employmentType: 'FULL_TIME', departmentId: null, reportsToId: null },
      { id: 'joy', orgId: 'other', userId: 'u-joy', firstName: 'Joy', status: 'ACTIVE', employmentType: 'INTERN', departmentId: null },
    ]),
    clockRule: table([]), clockPermit: table([]), attendance: table([]),
    user: table([{ id: 'u-hr', orgId: 'o', role: 'HR_MANAGER', active: true }]),
  };
  const attendance: any = {
    checkIn: async (id: string, orgId: string, dto: any) => { if (failCheckIn) throw new Error('Today is a day off'); calls.push(['in', id, dto]); return db.attendance.create({ data: { employeeId: id, orgId, checkIn: new Date(), checkOut: null, breakSec: 0, pausedAt: null } }); },
    checkOut: async (id: string, _o: string, dto: any) => { calls.push(['out', id, dto]); const r = await db.attendance.findFirst({ where: { employeeId: id, checkOut: null } }); return Object.assign(r, { checkOut: new Date(), pausedAt: null }); },
  };
  const storage: any = {
    keepsPrivateImages: () => connected,
    uploadPrivateImage: async (buffer: Buffer, folder: string) => { if (failUpload) throw new Error('down'); const key = `${folder}/${files.size}`; files.set(key, buffer); return { key }; },
    delete: async (k: string) => { if (failDelete) throw new Error('not deleted'); files.delete(k); }, getBuffer: async (k: string) => files.get(k),
  };
  const notify: any = { createNotification: async (n: any) => { notes.push(n); } };
  svc = new ClockService(db, attendance, storage, notify);
});
const rule = (r: object) => db.clockRule.create({ data: { orgId: 'o', scope: 'PERSON', target: 'asha', ...r } });
const noPhotos = () => db.clockRule.create({ data: { orgId: 'o', scope: 'ORG', target: '', photoIn: false, photoOut: false } });
const start = (dto: any = {}, photo?: Buffer) => svc.start('asha', 'o', dto, photo);

describe('starting work', () => {
  it('needs only a photo by default', async () => {
    await expect(start()).rejects.toThrow('Take a photo to clock in');
    await start({}, JPEG);
    expect(calls).toHaveLength(1);
  });
  it('says so plainly when the photo could not be saved', async () => {
    failUpload = true;
    await expect(start({}, JPEG)).rejects.toThrow('could not be saved');
    expect(calls).toHaveLength(0);
  });
  it('refuses without a photo when the rule asks for one, and keeps the photo when given', async () => {
    await rule({ photoIn: true });
    await expect(start()).rejects.toThrow('Take a photo to clock in');
    await start({}, JPEG);
    expect(db.attendance.rows[0].checkInPhoto).toContain('orgs/o/attendance');
  });
  it('refuses a file that is not a picture', async () => {
    await rule({ photoIn: true });
    await expect(start({}, Buffer.from('<svg onload=alert(1)>'.padEnd(2000)))).rejects.toThrow('photo');
  });
  it('a code works once and only for its person', async () => {
    await noPhotos();
    await rule({ permission: 'CODE' });
    const { code } = await svc.createCode(hr, 'o', 'asha');
    await start({ code });
    expect(db.clockPermit.rows[0].status).toBe('USED');
    expect(JSON.stringify(db.clockPermit.rows)).not.toContain(code);
  });
  it('a new code ends the old one', async () => {
    await noPhotos();
    await rule({ permission: 'CODE' });
    const first = await svc.createCode(hr, 'o', 'asha');
    let second = await svc.createCode(hr, 'o', 'asha');
    while (second.code === first.code) second = await svc.createCode(hr, 'o', 'asha');
    await expect(start({ code: first.code })).rejects.toThrow('not right');
    await start({ code: second.code });
  });
  it('five wrong tries end a code', async () => {
    await noPhotos();
    await rule({ permission: 'CODE' });
    const { code } = await svc.createCode(hr, 'o', 'asha');
    const wrong = code === '111111' ? '222222' : '111111';
    for (let i = 0; i < 5; i++) await expect(start({ code: wrong })).rejects.toThrow('not right');
    await expect(start({ code })).rejects.toThrow('no longer works');
  });
  it('does not use up the permission or keep the photo when clocking in fails', async () => {
    await rule({ permission: 'CODE', photoIn: true });
    const { code } = await svc.createCode(hr, 'o', 'asha');
    failCheckIn = true;
    await expect(start({ code }, JPEG)).rejects.toThrow('day off');
    expect(files.size).toBe(0);
    failCheckIn = false;
    await start({ code }, JPEG);
  });
});

describe('two taps at the same moment', () => {
  it('the tap that loses does not hand the used code back when the other one is already in', async () => {
    await noPhotos();
    await rule({ permission: 'CODE' });
    const { code } = await svc.createCode(hr, 'o', 'asha');
    await db.attendance.create({ data: { employeeId: 'asha', orgId: 'o', date: todayDate(), checkIn: new Date(), checkOut: null } });
    failCheckIn = true;
    await expect(start({ code })).rejects.toThrow();
    expect(db.clockPermit.rows[0].status).toBe('USED');
  });
});

describe('asking HR', () => {
  beforeEach(async () => { await noPhotos(); await rule({ permission: 'APPROVAL' }); });
  it('ask, approve, start; HR and the person get a notice', async () => {
    await expect(start()).rejects.toThrow('Ask HR');
    const { id } = await svc.ask('asha', 'o');
    expect(notes[0]).toMatchObject({ recipientId: 'u-hr' });
    await expect(start()).rejects.toThrow('not answered yet');
    await svc.decide(hr, 'o', id, true);
    expect(notes[1]).toMatchObject({ recipientId: 'u-asha' });
    await start();
  });
  it('asking twice does not create two requests', async () => {
    expect((await svc.ask('asha', 'o')).id).toBe((await svc.ask('asha', 'o')).id);
    expect(notes).toHaveLength(1);
  });
  it('a declined request keeps the door closed; the person may ask again', async () => {
    const { id } = await svc.ask('asha', 'o');
    await svc.decide(hr, 'o', id, false, 'Call me first');
    await expect(start()).rejects.toThrow('Call me first');
    expect((await svc.ask('asha', 'o')).id).not.toBe(id);
  });
  it('only the first answer counts', async () => {
    const { id } = await svc.ask('asha', 'o');
    await svc.decide(hr, 'o', id, false);
    await expect(svc.decide(hr, 'o', id, true)).rejects.toThrow('already answered');
  });
  it('HR cannot answer or make a code for themselves, nor for another company', async () => {
    await expect(svc.createCode(hr, 'o', 'aditi')).rejects.toThrow('yourself');
    await expect(svc.createCode(hr, 'o', 'joy')).rejects.toThrow('not found');
    await rule({ target: 'aditi', permission: 'APPROVAL' });
    const { id } = await svc.ask('aditi', 'o');
    await expect(svc.decide(hr, 'o', id, true)).rejects.toThrow('yourself');
  });
});

describe('breaks and stopping', () => {
  const working = (over: object = {}) => db.attendance.create({ data: { employeeId: 'asha', orgId: 'o', checkIn: new Date(Date.now() - 3_600_000), checkOut: null, breakSec: 0, pausedAt: null, sessionStart: null, workedSec: null, totalMinutes: null, ...over } });
  it('pause and resume leave the break out of the working time', async () => {
    const r = await working({ pausedAt: new Date(Date.now() - 600_000) });
    await svc.resume('asha', 'o');
    expect(r.pausedAt).toBeNull();
    expect(Math.abs(r.breakSec - 600)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.workedSec - 3000)).toBeLessThanOrEqual(1);
    expect(r.totalMinutes).toBe(50);
  });
  it('a second tap on Pause changes nothing', async () => {
    const r = await working();
    await svc.pause('asha', 'o');
    const at = r.pausedAt;
    await svc.pause('asha', 'o');
    expect(r.pausedAt).toBe(at);
  });
  it('no pause when HR switched it off, but a running break can always end', async () => {
    await rule({ pause: false });
    const r = await working();
    await expect(svc.pause('asha', 'o')).rejects.toThrow('switched off');
    r.pausedAt = new Date();
    await svc.resume('asha', 'o');
    expect(r.pausedAt).toBeNull();
  });
  it('clocking out asks for the note and the photo when the rule says so', async () => {
    await rule({ dayNote: true, photoOut: true });
    await working();
    await expect(svc.stop('asha', 'o', {}, JPEG)).rejects.toThrow('what you did');
    await expect(svc.stop('asha', 'o', { dayNote: '42 calls, 3 meetings booked' })).rejects.toThrow('photo');
    await svc.stop('asha', 'o', { dayNote: '42 calls, 3 meetings booked' }, JPEG);
    expect(db.attendance.rows[0]).toMatchObject({ dayNote: '42 calls, 3 meetings booked' });
  });
});

describe('photos', () => {
  const see = (user: any) => svc.photo(user, [], 'o', 'day1', 'in');
  beforeEach(async () => { files.set('k', JPEG); await db.attendance.create({ data: { id: 'day1', orgId: 'o', employeeId: 'asha', checkInPhoto: 'k', employee: { reportsToId: 'tara' } } }); });
  it('are for HR, the manager and the person', async () => {
    for (const u of [hr, { role: 'EMPLOYEE', employeeId: 'asha' }, { role: 'REPORTING_MANAGER', employeeId: 'tara' }]) expect((await see(u)).type).toBe('image/jpeg');
  });
  it('are not for colleagues, nor for another manager', async () => {
    await expect(see({ role: 'EMPLOYEE', employeeId: 'kabir' })).rejects.toThrow();
    await expect(see({ role: 'REPORTING_MANAGER', employeeId: 'neel' })).rejects.toThrow();
  });
});

describe('old photos', () => {
  it('are deleted once three days have passed, newer ones stay', async () => {
    const day = (n: number) => new Date(+todayDate() - n * 86_400_000);
    files.set('old', JPEG); files.set('new', JPEG);
    await db.attendance.create({ data: { date: day(4), checkInPhoto: 'old', checkIn: day(4), checkOut: day(4) } });
    await db.attendance.create({ data: { date: day(3), checkInPhoto: 'new', checkIn: day(3), checkOut: day(3) } });
    await svc.housekeeping();
    expect([...files.keys()]).toEqual(['new']);
    expect(db.attendance.rows.map((r: any) => r.checkInPhoto)).toEqual([null, 'new']);
  });
  it('a deletion that fails is tried again next time', async () => {
    const day = new Date(+todayDate() - 9 * 86_400_000);
    files.set('old', JPEG);
    await db.attendance.create({ data: { date: day, checkOutPhoto: 'old', checkIn: day, checkOut: day } });
    failDelete = true;
    await svc.housekeeping();
    expect(db.attendance.rows[0].checkOutPhoto).toBe('old');
    failDelete = false;
    await svc.housekeeping();
    expect(db.attendance.rows[0].checkOutPhoto).toBeNull();
  });
});

describe('photos for one person', () => {
  it('HR pauses them for some days, and only for a person', async () => {
    db.clockRule.upsert = async ({ create }: any) => db.clockRule.create({ data: create });
    db.department = table([]);
    const tomorrow = new Date(+todayDate() + 86_400_000).toISOString().slice(0, 10);
    await svc.setRule(hr, 'o', { scope: 'PERSON', target: 'asha', photoOffUntil: tomorrow });
    await start();
    expect(calls).toHaveLength(1);
    await expect(svc.setRule(hr, 'o', { scope: 'ORG', photoOffUntil: tomorrow })).rejects.toThrow('one person');
  });
});

describe('without Cloudinary', () => {
  it('HR cannot switch photos on, and nobody is locked out by a rule from before', async () => {
    connected = false;
    await expect(svc.setRule(hr, 'o', { scope: 'ORG', photoIn: true })).rejects.toThrow('Cloudinary');
    await rule({ photoIn: true, photoOut: true });
    await start();
    expect(calls).toHaveLength(1);
  });
});
