/* Demo hotel: The Banyan House, a 20-room independent hotel in Kochi. */
import { PrismaClient, type ReservationStatus, type PaymentMethod } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, fromISO, hotelToday, nightsBetween } from "../src/lib/dates";
import { taxFor } from "../src/lib/money";
import { roomTaxBps } from "../src/lib/folio";

const prisma = new PrismaClient();
const T = hotelToday("Asia/Kolkata");
const rupees = (r: number) => r * 100;

async function main() {
  console.log(`Seeding demo hotel (today = ${T})…`);
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.housekeepingTask.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.charge.deleteMany(),
    prisma.reservation.deleteMany(),
    prisma.maintenanceBlock.deleteMany(),
    prisma.guest.deleteMany(),
    prisma.room.deleteMany(),
    prisma.roomType.deleteMany(),
    prisma.session.deleteMany(),
    prisma.user.deleteMany(),
    prisma.hotelSettings.deleteMany(),
  ]);

  const settings = await prisma.hotelSettings.create({
    data: {
      id: 1,
      name: "The Banyan House",
      address: "14 Princess Street, Fort Kochi, Kerala 682001",
      phone: "+91 484 221 0400",
      email: "stay@banyanhouse.example",
      gstin: "32AABCB1234F1Z5",
    },
  });

  const hash = await bcrypt.hash("banyan123", 10);
  const [manager, desk] = await Promise.all([
    prisma.user.create({ data: { email: "manager@banyan.test", name: "Meera Menon", role: "ADMIN", passwordHash: hash } }),
    prisma.user.create({ data: { email: "desk@banyan.test", name: "Arjun Pillai", role: "FRONT_DESK", passwordHash: hash } }),
    prisma.user.create({ data: { email: "housekeeping@banyan.test", name: "Lakshmi Nair", role: "HOUSEKEEPING", passwordHash: hash } }),
  ]);

  const types = {
    CLS: await prisma.roomType.create({ data: { code: "CLS", name: "Classic Queen", capacity: 2, baseRate: rupees(4200), description: "Courtyard-facing queen room.", amenities: ["Queen bed", "Rain shower", "Wi-Fi", "Tea tray"] } }),
    DLX: await prisma.roomType.create({ data: { code: "DLX", name: "Deluxe King", capacity: 3, baseRate: rupees(6500), description: "King room with a window seat.", amenities: ["King bed", "Bathtub", "Wi-Fi", "Minibar", "Work desk"] } }),
    FAM: await prisma.roomType.create({ data: { code: "FAM", name: "Family Twin", capacity: 4, baseRate: rupees(7800), description: "Two doubles, sofa nook.", amenities: ["2 double beds", "Sofa", "Wi-Fi", "Minibar"] } }),
    STE: await prisma.roomType.create({ data: { code: "STE", name: "Banyan Suite", capacity: 4, baseRate: rupees(11500), description: "Suite with private verandah overlooking the banyan tree.", amenities: ["King bed", "Verandah", "Living room", "Bathtub", "Butler service"] } }),
  };

  const layout: [string, number, keyof typeof types][] = [
    ["101", 1, "CLS"], ["102", 1, "CLS"], ["103", 1, "CLS"], ["104", 1, "DLX"], ["105", 1, "DLX"], ["106", 1, "FAM"],
    ["201", 2, "CLS"], ["202", 2, "CLS"], ["203", 2, "DLX"], ["204", 2, "DLX"], ["205", 2, "DLX"], ["206", 2, "FAM"], ["207", 2, "FAM"],
    ["301", 3, "DLX"], ["302", 3, "DLX"], ["303", 3, "FAM"], ["304", 3, "STE"], ["305", 3, "STE"], ["306", 3, "STE"], ["307", 3, "CLS"],
  ];
  const rooms: Record<string, { id: string; typeId: string; rate: number }> = {};
  for (const [number, floor, code] of layout) {
    const r = await prisma.room.create({ data: { number, floor, roomTypeId: types[code].id } });
    rooms[number] = { id: r.id, typeId: types[code].id, rate: types[code].baseRate };
  }

  const guestsData = [
    ["Aarav", "Sharma", "+91 98450 11223", "aarav.sharma@example.in"],
    ["Priya", "Raghunathan", "+91 98860 44120", "priya.r@example.in"],
    ["Venkataraghavan", "Subramaniam-Iyengar", "+91 94440 99871", "venkat.si@example.in"],
    ["Ananya", "Krishnamurthy", "+91 99000 23456", "ananya.k@example.in"],
    ["Rohan", "Mehta", "+91 98200 77881", "rohan.mehta@example.in"],
    ["Fatima", "Sheikh", "+91 97690 11002", null],
    ["Siddharth", "Varadarajan", "+91 98451 66009", "sid.v@example.in"],
    ["Kavya", "Nambiar", "+91 94470 12345", "kavya.n@example.in"],
    ["Thomas", "Kuruvilla", "+91 94460 88213", "thomas.k@example.in"],
    ["Ishita", "Banerjee", "+91 98300 45612", "ishita.b@example.in"],
    ["Daniel", "Fernandes", "+91 98220 99000", "daniel.f@example.in"],
    ["Anastasia", "Fernandes-Rodrigues", "+351 912 345 678", "anastasia.fr@example.pt"],
    ["Harpreet", "Kaur Dhillon", "+91 98140 33221", null],
    ["Mohammed", "Irfan", "+91 98470 55667", "irfan.m@example.in"],
    ["Neha", "Joshi", "+91 98190 12021", "neha.j@example.in"],
    ["Karthik", "Ramaswamy", "+91 98410 44556", "karthik.r@example.in"],
    ["Sophie", "Laurent", "+33 6 12 34 56 78", "sophie.l@example.fr"],
    ["Rahul", "Deshpande", "+91 98500 76543", "rahul.d@example.in"],
    ["Divya", "Menon", "+91 94950 22110", "divya.m@example.in"],
    ["Arjun", "Chatterjee", "+91 98310 99887", null],
    ["Meenakshi", "Sundaram", "+91 94430 66554", "meenakshi.s@example.in"],
    ["Vikram", "Singh Rathore", "+91 98290 11234", "vikram.sr@example.in"],
  ] as const;
  const guests: string[] = [];
  for (const [i, [firstName, lastName, phone, email]] of guestsData.entries()) {
    const g = await prisma.guest.create({
      data: {
        firstName,
        lastName,
        phone,
        email,
        vip: i === 2 || i === 11,
        nationality: phone.startsWith("+91") ? "Indian" : "Foreign national",
        notes: i === 2 ? "Prefers high floor, allergic to feather pillows." : i === 11 ? "Repeat guest. Requests airport pickup." : "",
        idType: i % 3 === 0 ? "Aadhaar" : undefined,
        idNumber: i % 3 === 0 ? `XXXX XXXX ${String(4000 + i * 37).slice(-4)}` : undefined,
      },
    });
    guests.push(g.id);
  }

  let codeN = 0;
  const code = () => `BH${(100 + codeN++).toString(36).toUpperCase()}${"QRSTUV"[codeN % 6]}${codeN % 10}`;
  let invoiceCounter = settings.invoiceCounter;

  async function stay(o: {
    guest: number;
    room?: string;
    type?: keyof typeof types;
    from: number;
    nights: number;
    status: ReservationStatus;
    paid?: [PaymentMethod, number, string?][];
    addons?: [string, number][];
    source?: string;
    eta?: string;
    notes?: string;
    rate?: number;
    adults?: number;
  }) {
    const checkIn = addDays(T, o.from);
    const checkOut = addDays(checkIn, o.nights);
    const room = o.room ? rooms[o.room] : undefined;
    const typeId = room?.typeId ?? types[o.type!].id;
    const rate = o.rate ?? room?.rate ?? types[o.type!].baseRate;
    const posted = o.status === "CHECKED_IN" || o.status === "CHECKED_OUT";
    const res = await prisma.reservation.create({
      data: {
        code: code(),
        guestId: guests[o.guest],
        roomTypeId: typeId,
        roomId: room?.id ?? null,
        checkIn: fromISO(checkIn),
        checkOut: fromISO(checkOut),
        adults: o.adults ?? 2,
        rate,
        status: o.status,
        source: o.source ?? "Direct",
        arrivalTime: o.eta,
        notes: o.notes ?? "",
        checkedInAt: posted ? new Date(fromISO(checkIn).getTime() + 9 * 3600_000) : null,
        checkedOutAt: o.status === "CHECKED_OUT" ? new Date(fromISO(checkOut).getTime() + 5 * 3600_000) : null,
        invoiceNumber: o.status === "CHECKED_OUT" ? `BH-${++invoiceCounter}` : null,
        cancelledAt: o.status === "CANCELLED" ? new Date() : null,
        cancelReason: o.status === "CANCELLED" ? "Guest changed travel plans" : null,
      },
    });
    if (posted) {
      const bps = roomTaxBps(rate, settings);
      const lastNight = o.status === "CHECKED_IN" ? nightsBetween(checkIn, checkOut) : nightsBetween(checkIn, checkOut);
      await prisma.charge.createMany({
        data: lastNight.map((d) => ({
          reservationId: res.id, type: "ROOM" as const, description: `Room ${o.room} — night of ${d}`, amount: rate, taxBps: bps, taxAmount: taxFor(rate, bps), serviceDate: fromISO(d), createdById: desk.id,
        })),
      });
      for (const [desc, amt] of o.addons ?? []) {
        await prisma.charge.create({
          data: { reservationId: res.id, type: "ADDON", description: desc, amount: rupees(amt), taxBps: settings.addonTaxBps, taxAmount: taxFor(rupees(amt), settings.addonTaxBps), serviceDate: fromISO(checkIn > T ? T : addDays(checkIn, 1) > T ? checkIn : addDays(checkIn, 1)), createdById: desk.id },
        });
      }
    }
    for (const [method, amt, ref] of o.paid ?? []) {
      await prisma.payment.create({ data: { reservationId: res.id, method, amount: amt, reference: ref, receivedById: desk.id, createdAt: new Date(fromISO(checkIn).getTime() + 10 * 3600_000) } });
    }
    await prisma.auditLog.create({ data: { userId: desk.id, action: "RESERVATION_CREATED", entityType: "Reservation", entityId: res.id, createdAt: new Date(fromISO(checkIn).getTime() - 10 * 86400_000) } });
    return res;
  }

  /** Full settlement amount for a posted stay (room nights + add-ons + tax). */
  const totalFor = (rate: number, nights: number, addons: [string, number][] = []) => {
    const bps = roomTaxBps(rate, settings);
    return nights * (rate + taxFor(rate, bps)) + addons.reduce((a, [, amt]) => a + rupees(amt) + taxFor(rupees(amt), settings.addonTaxBps), 0);
  };

  // ---- Departed (history, revenue for reports)
  for (let k = 0; k < 10; k++) {
    const roomNo = ["101", "104", "203", "206", "301", "304", "102", "205", "303", "306"][k];
    const from = -18 + k;
    const nights = 2 + (k % 3);
    const r = rooms[roomNo];
    const addons: [string, number][] = k % 2 ? [["Breakfast for two", 900]] : [];
    await stay({ guest: 12 + (k % 10), room: roomNo, from, nights, status: "CHECKED_OUT", addons, paid: [[(["UPI", "CARD_TERMINAL", "CASH", "BANK_TRANSFER"] as PaymentMethod[])[k % 4], totalFor(r.rate, nights, addons), k % 4 === 2 ? undefined : `REF${88120 + k}`]], source: ["Booking.com", "Direct", "MakeMyTrip", "Website"][k % 4] });
  }
  // A departed stay left with a manager-approved balance (corporate bill-to)
  const corp = await stay({ guest: 21, room: "302", from: -6, nights: 3, status: "CHECKED_OUT", addons: [["Airport transfer", 1800]], paid: [["UPI", rupees(10000), "UPI4471230091"]], source: "Corporate" });
  await prisma.reservation.update({ where: { id: corp.id }, data: { balanceOverride: "Corporate account — invoice to Rathore Textiles, approved by GM" } });
  await prisma.auditLog.create({ data: { userId: manager.id, action: "MANAGER_OVERRIDE", entityType: "Reservation", entityId: corp.id, reason: "Corporate account — invoice to Rathore Textiles, approved by GM", details: { kind: "CHECKOUT_WITH_BALANCE" } } });

  // ---- In house
  await stay({ guest: 0, room: "104", from: -2, nights: 4, status: "CHECKED_IN", addons: [["Laundry", 650]], paid: [["UPI", rupees(10000), "UPI3391002211"]], notes: "Late checkout requested" }); // balance due, departs in 2
  await stay({ guest: 2, room: "304", from: -1, nights: 4, status: "CHECKED_IN", paid: [["CARD_TERMINAL", totalFor(rooms["304"].rate, 4), "SLIP 004512"]], source: "Direct", notes: "Anniversary — cake arranged for tonight" }); // settled
  await stay({ guest: 4, room: "201", from: -3, nights: 3, status: "CHECKED_IN", addons: [["Minibar", 480]], paid: [["CASH", rupees(9000)]], source: "Booking.com" }); // departs today, balance due
  await stay({ guest: 5, room: "106", from: -2, nights: 2, status: "CHECKED_IN", paid: [["UPI", totalFor(rooms["106"].rate, 2), "UPI5560019921"]], adults: 3 }); // departs today, settled -> same-day turnover with arrival
  await stay({ guest: 6, room: "203", from: -1, nights: 3, status: "CHECKED_IN", source: "MakeMyTrip" }); // nothing paid yet
  await stay({ guest: 7, room: "301", from: -4, nights: 6, status: "CHECKED_IN", paid: [["BANK_TRANSFER", rupees(25000), "UTR KKBK0012239981"]], source: "Corporate" });
  await stay({ guest: 11, room: "306", from: 0, nights: 3, status: "CHECKED_IN", paid: [["CARD_TERMINAL", rupees(15000), "SLIP 004533"]], source: "Website", notes: "Early check-in granted" });

  // ---- Arriving today
  await stay({ guest: 8, room: "106", from: 0, nights: 2, status: "CONFIRMED", eta: "15:30", source: "Phone", notes: "Same-day turnover after 106 departs", adults: 3 }); // room 106 still occupied/dirty → blocked arrival
  await stay({ guest: 9, room: "202", from: 0, nights: 1, status: "CONFIRMED", eta: "14:00", source: "Booking.com" }); // 202 will be dirty
  await stay({ guest: 10, room: "105", from: 0, nights: 3, status: "CONFIRMED", eta: "18:45", paid: [["UPI", rupees(5000), "UPI7781200034"]], source: "Website" }); // clean, ready
  await stay({ guest: 3, type: "DLX", from: 0, nights: 2, status: "CONFIRMED", eta: "20:00", source: "Direct" }); // unassigned
  await stay({ guest: 13, room: "102", from: -1, nights: 2, status: "CONFIRMED", source: "Agoda", notes: "Did not arrive yesterday" }); // no-show candidate

  // ---- Future
  await stay({ guest: 14, room: "205", from: 1, nights: 2, status: "CONFIRMED", source: "Direct" });
  await stay({ guest: 15, room: "303", from: 2, nights: 4, status: "CONFIRMED", source: "MakeMyTrip", adults: 4 });
  await stay({ guest: 16, room: "201", from: 0 + 1, nights: 3, status: "TENTATIVE", source: "Travel agent", notes: "Hold until deposit received" });
  await stay({ guest: 17, type: "CLS", from: 3, nights: 2, status: "CONFIRMED", source: "Phone" });
  await stay({ guest: 18, room: "304", from: 3, nights: 2, status: "CONFIRMED", source: "Direct" }); // turnover on 304's departure day
  await stay({ guest: 19, room: "101", from: 5, nights: 5, status: "CONFIRMED", source: "Booking.com" });
  await stay({ guest: 20, room: "207", from: 4, nights: 3, status: "CONFIRMED", source: "Website", paid: [["UPI", rupees(8000), "UPI0099118822"]] });
  await stay({ guest: 1, room: "302", from: 6, nights: 2, status: "CONFIRMED", source: "Direct" });
  await stay({ guest: 12, room: "103", from: 2, nights: 2, status: "CANCELLED", source: "Booking.com" });

  // ---- Maintenance
  await prisma.maintenanceBlock.create({ data: { roomId: rooms["305"].id, startDate: fromISO(addDays(T, -1)), endDate: fromISO(addDays(T, 3)), reason: "AC compressor replacement" } });
  await prisma.maintenanceBlock.create({ data: { roomId: rooms["207"].id, startDate: fromISO(addDays(T, 8)), endDate: fromISO(addDays(T, 10)), reason: "Repainting" } });

  // ---- Housekeeping state
  const dirty = ["202", "206", "102", "303"];
  for (const n of dirty) await prisma.room.update({ where: { id: rooms[n].id }, data: { housekeepingStatus: "DIRTY" } });
  await prisma.room.update({ where: { id: rooms["205"].id }, data: { housekeepingStatus: "IN_PROGRESS" } });
  await prisma.room.update({ where: { id: rooms["106"].id }, data: { housekeepingStatus: "DIRTY" } });
  await prisma.housekeepingTask.createMany({
    data: [
      { roomId: rooms["202"].id, type: "Checkout clean", priority: "URGENT", notes: "Arrival expected today 14:00" },
      { roomId: rooms["206"].id, type: "Checkout clean", priority: "NORMAL" },
      { roomId: rooms["102"].id, type: "Checkout clean", priority: "NORMAL" },
      { roomId: rooms["303"].id, type: "Deep clean", priority: "HIGH", notes: "Family arriving in 2 days — check extra bedding" },
      { roomId: rooms["205"].id, type: "Checkout clean", priority: "HIGH", status: "IN_PROGRESS", startedAt: new Date(Date.now() - 20 * 60_000) },
      { roomId: rooms["106"].id, type: "Stayover tidy", priority: "NORMAL", notes: "Guest departing today; full clean after checkout" },
      { roomId: rooms["304"].id, type: "Turndown", priority: "LOW", notes: "Anniversary setup" },
    ],
  });
  await prisma.hotelSettings.update({ where: { id: 1 }, data: { invoiceCounter } });

  console.log("Seed complete. Demo logins (password banyan123): manager@banyan.test · desk@banyan.test · housekeeping@banyan.test");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
