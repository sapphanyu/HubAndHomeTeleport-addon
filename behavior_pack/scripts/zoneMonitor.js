/**
 * HubAndHomeTeleport - Minecraft Bedrock Addon
 * Author: สัพพัญญู คำตุ้ม
 * Repository: https://github.com/sapphanyu/HubAndHomeTeleport-addon
 * Copyright (c) 2026 สัพพัญญู คำตุ้ม. All Rights Reserved.
 */

import { system, world } from "@minecraft/server";
import { ZONE_ACTIONBAR_REFRESH_TICKS, ZONE_CHECK_INTERVAL_TICKS } from "./config.js";
import { getHome, getHub, getSettings } from "./storage.js";
import { calculateDistance3D, isInOverworld } from "./teleport.js";

/** @type {Map<string, { zone: string, lastShownTick: number }>} */
const playerZoneState = new Map();

const ZONE_MESSAGES = Object.freeze({
    both: "§e✦ อยู่ในรัศมีวาป — ใช้ /warp:hub หรือ /warp:home",
    home_can_hub: "§a✦ อยู่ในรัศมี HOME — พิมพ์ /warp:hub เพื่อวาปไป HUB",
    hub_can_home: "§b✦ อยู่ในรัศมี HUB — พิมพ์ /warp:home เพื่อวาปกลับ HOME",
    hub_no_home: "§e✦ อยู่ที่จุด HUB — ตั้งบ้านด้วย /warp:sethome เพื่อเริ่มใช้วาป"
});

/**
 * Determine which warp zone state the player is currently standing in.
 * @param {import("@minecraft/server").Player} player
 * @param {{ x: number, y: number, z: number } | null} hub
 * @param {{ hubRadius: number, homeRadius: number }} settings
 * @returns {string}
 */
function detectZone(player, hub, settings) {
    if (!isInOverworld(player)) return "none";

    const home = getHome(player);
    const inHubZone = hub !== null && calculateDistance3D(player.location, hub) <= settings.hubRadius;
    const inHomeZone = home !== null && calculateDistance3D(player.location, home) <= settings.homeRadius;

    if (inHubZone && inHomeZone) return "both";
    if (inHomeZone && hub !== null) return "home_can_hub";
    if (inHubZone && home !== null) return "hub_can_home";
    if (inHubZone && home === null) return "hub_no_home";
    return "none";
}

/**
 * Start the lightweight Actionbar zone monitor loop.
 */
export function startZoneMonitor() {
    world.afterEvents.playerLeave.subscribe((event) => {
        playerZoneState.delete(event.playerId);
    });

    system.runInterval(() => {
        const players = world.getAllPlayers();
        if (players.length === 0) return;

        const hub = getHub();
        const settings = getSettings();
        const currentTick = system.currentTick;

        for (const player of players) {
            if (!player.isValid) continue;

            const prev = playerZoneState.get(player.id) ?? { zone: "none", lastShownTick: 0 };
            const currentZone = detectZone(player, hub, settings);

            if (currentZone !== prev.zone) {
                if (currentZone === "none") {
                    if (prev.zone === "both" || prev.zone === "home_can_hub" || prev.zone === "hub_can_home") {
                        try {
                            player.onScreenDisplay.setActionBar("§7ออกจากรัศมีวาปแล้ว");
                        } catch {
                            // Ignore UI display errors
                        }
                    }
                } else {
                    const msg = ZONE_MESSAGES[currentZone];
                    if (msg) {
                        try {
                            player.onScreenDisplay.setActionBar(msg);
                        } catch {
                            // Ignore UI display errors
                        }
                    }
                }

                playerZoneState.set(player.id, { zone: currentZone, lastShownTick: currentTick });
            } else if (
                currentZone !== "none" &&
                currentZone !== "hub_no_home" &&
                currentTick - prev.lastShownTick >= ZONE_ACTIONBAR_REFRESH_TICKS
            ) {
                const msg = ZONE_MESSAGES[currentZone];
                if (msg) {
                    try {
                        player.onScreenDisplay.setActionBar(msg);
                    } catch {
                        // Ignore UI display errors
                    }
                }
                prev.lastShownTick = currentTick;
            }
        }
    }, ZONE_CHECK_INTERVAL_TICKS);
}
