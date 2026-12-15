# PLAN — OEE job card (QR) + data when the OEE server is off

Status: PARKED (นนท์ 2026-12-15: "บันทึกใส่ไว้ในแผนก่อน" - continue later). Nothing built yet.

## What we found (read-only trace, 2026-12-15)
- ERP does NOT push W/O to OEE, and FiSMaC never connects to ERP. The only bridge is the paper card:
  ERP report `pp21won1_CHR.rpt` (form PP21WON1_CHR "OEEjobBarcode") prints a QR, the operator scans it at the FIS box.
- QR text (scanner, not phone - phone apps trim the spaces):
  `JOB/26WO0112010059  32192285              004000003500000`
  - `JOB/` prefix · W/O 14 chars + 2 spaces (PD20WOI1.FWONO) · Part No = SD05PDDS.FPDNAMET padded with spaces
  - 6 digits qty = FWOQTY (004000) · 6 digits CT x100 = BD01STB1.FOPRUN (003500 = 35.00 s)
  - last 3 digits `000` = probably cavity (rpt references FCAVQTY, empty in ERP) - NOT confirmed
  - total length 57; FiSMaC most likely parses by fixed position.
- FiSMaC stores: jb_data (job summary at job end, TARGET = FWOQTY in 789/845 jobs, rest hand-edited),
  status_data (run/stop of the running job), shift_oee_all_data (shift OEE, GRAVITY = cavity),
  hourly PLAN_1..24 / ACT_1..24, part_map (own part names).
- Actual = machine count pulse (relay MY2N -> S1) x cavity. Plan = time / CT x cavity (inferred, not verified on real values).

## Slice A — print our own OEE job card in CHR-Nexus
1. Byte-compare: build the QR text for several W/O (incl. part no with spaces, e.g. "VPPR 0203040",
   long part no, qty > 99999?) and compare char by char with the ERP card scan. Confirm field widths and the last 3 digits.
2. Page in CHR-Nexus (PC / production area): pick W/O from the ERP copy, card layout of our own, batch print.
   Data from ERP read-only copy; nothing written to ERP or FiSMaC.
3. Pilot: 1 machine, 1 job; check MACHINE RESULT shows Job / Target / CT correctly before rollout.

## Slice B — keep data flowing when the OEE server (.158) is off
Fact: when .158 is off nothing collects data (FiSMaC runs there). Options, in order:
- A. Keep .158 up: UPS, BIOS power-on after AC loss, auto-login + FiSMaC auto-start, no forced Windows Update reboot,
  CHR-Nexus alert when FIS source silent > 2 min. Needs owner OK (it is the running system's machine).
- B. Own parallel counter per machine (ESP32/PLC like PLC & IOT Lab W1/W2): separate sensor or opto-isolated tap,
  never disturb G'TEK wiring, send straight to CHR-Nexus. Needs approval (touches the machine). Pilot 1 machine.
- C. Talk to G'TEK boxes directly - NOT recommended (unknown protocol, collides with FiSMaC, running system).
- First check: does status_data have time gaps matching past .158 outages (do the boxes buffer?).

## Rules
- ERP .10 and FiSMaC/.158 = SELECT only. No writes, no config changes without นนท์ + owner approval.
- No IPs / secrets in artifacts.
