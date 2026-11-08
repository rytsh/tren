import { describe, expect, it } from "vitest";
import { VEHICLES, linkGap } from "../src/lib/vehicles";
import { param } from "../src/lib/params";

describe("2-4-0 articulation metadata", () => {
  const loco = VEHICLES["bd-040"];
  it("keeps saved model id but uses two distinct yaw pivots", () => {
    expect(loco.pivots).toEqual([param("lb_pivot_world"), param("lt_pin_x")]);
    expect(loco.articulated?.driveCentre).toBe(param("lb_x"));
    expect(loco.articulated?.drivePin).not.toBe(loco.articulated?.driveCentre);
    expect(loco.articulated?.pilotAxle).toBe(param("lt_axle_x"));
    expect(loco.articulated?.pilotAxle).toBeGreaterThan(loco.articulated!.pilotPin);
  });
  it("does not mistake asymmetric pivot midpoint for body origin", () => {
    expect((loco.pivots[0] + loco.pivots[1]) / 2).not.toBe(0);
    expect(loco.cadCentreX).toBe(param("track_len") / 2);
  });
  it("retains the existing loco-to-tender drawbar and tender-to-car hook gap", () => {
    expect(linkGap(loco, VEHICLES["tender-160"])).toBe(param("db_pitch"));
    expect(linkGap(VEHICLES["tender-160"], VEHICLES["yolcu-250"])).toBe(param("cpl_gap"));
  });
});

describe("250 single-axle trucks", () => {
  it("every current car carries one independently steering axle at either end", () => {
    for (const id of ["yolcu-250","enerji-250","sarj-250","ses-250","gozlem-250","radar-250"]) {
      const car = VEHICLES[id];
      expect(car.singleAxleTrucks?.centres).toEqual([param("car_bogie_x"),-param("car_bogie_x")]);
      expect(car.singleAxleTrucks?.limit).toBe(param("car_axle_swing"));
    }
  });
});
