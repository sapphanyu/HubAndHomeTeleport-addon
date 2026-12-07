/**
 * HubAndHomeTeleport - Minecraft Bedrock Addon
 * Author: สัพพัญญู คำตุ้ม
 * Repository: https://github.com/sapphanyu/HubAndHomeTeleport-addon
 * Copyright (c) 2026 สัพพัญญู คำตุ้ม. All Rights Reserved.
 */

import { PlayerPermissionLevel, world } from "@minecraft/server";
import {
    OVERWORLD_ID,
    PREFIX,
    formatCoords,
    formatDistance,
    formatDuration
} from "./config.js";
import {
    createPointFromPlayer,
    getHome,
    getHub,
    getLastSetHome,
    getLastTeleport,
    getSettings,
    setHome,
    setHub,
    setLastSetHome,
    setLastTeleport
} from "./storage.js";

/**
 * Check whether the player has server Operator permission.
 * @param {import("@minecraft/server").Player} player
 * @returns {boolean}
 */
export function isOperator(player) {
    return player.playerPermissionLevel === PlayerPermissionLevel.Operator;
}

/**
 * Check whether this player currently bypasses radius and cooldown checks.
 * @param {import("@minecraft/server").Player} player
 * @param {{ opBypass: boolean }} settings
 * @returns {boolean}
 */
export function shouldBypass(player, settings) {
    return Boolean(settings.opBypass && isOperator(player));
}

/**
 * Check whether the player is currently in the Overworld.
 * @param {import("@minecraft/server").Player} player
 * @returns {boolean}
 */
export function isInOverworld(player) {
    return player.dimension.id === OVERWORLD_ID;
}

/**
 * Calculate 3D Euclidean distance between two coordinates.
 * @param {{ x: number, y: number, z: number }} a
 * @param {{ x: number, y: number, z: number }} b
 * @returns {number}
 */
export function calculateDistance3D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Remaining teleport cooldown in milliseconds (0 if ready).
 * @param {import("@minecraft/server").Player} player
 * @param {{ teleportCooldownSeconds: number }} settings
 * @returns {number}
 */
export function getRemainingTeleportCooldownMs(player, settings) {
    if (settings.teleportCooldownSeconds <= 0) return 0;
    const last = getLastTeleport(player);
    if (last <= 0) return 0;
    const elapsed = Date.now() - last;
    if (elapsed < 0) return 0;
    const cooldownMs = settings.teleportCooldownSeconds * 1000;
    return Math.max(0, cooldownMs - elapsed);
}

/**
 * Remaining set-home cooldown in milliseconds (0 if ready or first time).
 * @param {import("@minecraft/server").Player} player
 * @param {{ setHomeCooldownMinutes: number }} settings
 * @returns {number}
 */
export function getRemainingSetHomeCooldownMs(player, settings) {
    if (settings.setHomeCooldownMinutes <= 0) return 0;
    if (!getHome(player)) return 0;
    const last = getLastSetHome(player);
    if (last <= 0) return 0;
    const elapsed = Date.now() - last;
    if (elapsed < 0) return 0;
    const cooldownMs = settings.setHomeCooldownMinutes * 60 * 1000;
    return Math.max(0, cooldownMs - elapsed);
}

/**
 * Spawn subtle portal particles at a location (ignores errors on unloaded chunks).
 * @param {import("@minecraft/server").Dimension} dimension
 * @param {{ x: number, y: number, z: number }} location
 */
function spawnWarpParticles(dimension, location) {
    const offsets = [
        { dx: 0, dy: 0.6, dz: 0 },
        { dx: 0.45, dy: 1.0, dz: 0 },
        { dx: -0.45, dy: 1.0, dz: 0 },
        { dx: 0, dy: 1.0, dz: 0.45 },
        { dx: 0, dy: 1.0, dz: -0.45 },
        { dx: 0, dy: 1.5, dz: 0 }
    ];
    for (const offset of offsets) {
        const pos = {
            x: location.x + offset.dx,
            y: location.y + offset.dy,
            z: location.z + offset.dz
        };
        try {
            dimension.spawnParticle("minecraft:endrod", pos);
        } catch {
            // Safely ignore if chunk is not yet loaded
        }
    }
}

/**
 * Play sound safely for a player.
 * @param {import("@minecraft/server").Player} player
 * @param {string} soundId
 * @param {number} [volume]
 * @param {number} [pitch]
 */
function playSoundSafe(player, soundId, volume = 0.8, pitch = 1.0) {
    try {
        player.playSound(soundId, { volume, pitch });
    } catch {
        // Ignore sound playback errors
    }
}

/**
 * Set the global HUB location (OP only, Overworld only).
 * @param {import("@minecraft/server").Player} player
 */
export function handleSetHub(player) {
    if (!isOperator(player)) {
        player.sendMessage(`${PREFIX}§cเฉพาะแอดมิน (OP) เท่านั้นที่สามารถตั้งจุด HUB ได้`);
        playSoundSafe(player, "note.bass", 0.6, 0.7);
        return;
    }

    if (!isInOverworld(player)) {
        player.sendMessage(`${PREFIX}§cสามารถตั้งจุด HUB ได้เฉพาะในมิติ Overworld เท่านั้น`);
        playSoundSafe(player, "note.bass", 0.6, 0.7);
        return;
    }

    const point = createPointFromPlayer(player);
    setHub(point);
    playSoundSafe(player, "random.levelup", 0.8, 1.1);
    player.sendMessage(`${PREFIX}§aตั้งจุด §bHUB §aของเซิร์ฟเวอร์เรียบร้อยแล้ว §7(${formatCoords(point)})`);
}

/**
 * Set or move the player's personal HOME location (Overworld only, cooldown on moving).
 * @param {import("@minecraft/server").Player} player
 */
export function handleSetHome(player) {
    if (!isInOverworld(player)) {
        player.sendMessage(`${PREFIX}§cสามารถตั้งจุด HOME ได้เฉพาะในมิติ Overworld เท่านั้น`);
        playSoundSafe(player, "note.bass", 0.6, 0.7);
        return;
    }

    const settings = getSettings();
    const existingHome = getHome(player);
    const bypass = shouldBypass(player, settings);

    if (existingHome && !bypass) {
        const remainingMs = getRemainingSetHomeCooldownMs(player, settings);
        if (remainingMs > 0) {
            player.sendMessage(
                `${PREFIX}§cคุณเพิ่งย้ายตำแหน่งบ้านไป กรุณารออีก §e${formatDuration(remainingMs)} §cจึงจะย้ายจุด HOME ได้อีกครั้ง`
            );
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }
    }

    const point = createPointFromPlayer(player);
    setHome(player, point);
    setLastSetHome(player, Date.now());
    playSoundSafe(player, "random.orb", 0.8, 1.2);

    const actionText = existingHome ? "ย้ายจุด §eHOME §aของคุณเรียบร้อยแล้ว" : "ตั้งจุด §eHOME §aของคุณเรียบร้อยแล้ว";
    const bypassSuffix = existingHome && bypass ? " §7(OP Bypass)" : "";
    player.sendMessage(`${PREFIX}§a${actionText} §7(${formatCoords(point)})${bypassSuffix}`);
}

/**
 * Teleport a player to the server HUB.
 * Requires standing within homeRadius of their own HOME in Overworld (unless OP Bypass).
 * @param {import("@minecraft/server").Player} player
 */
export function handleWarpToHub(player) {
    const settings = getSettings();
    const hub = getHub();
    const home = getHome(player);
    const bypass = shouldBypass(player, settings);

    if (!hub) {
        player.sendMessage(`${PREFIX}§cยังไม่ได้ตั้งจุด HUB ของเซิร์ฟเวอร์ กรุณาติดต่อแอดมิน (OP)`);
        playSoundSafe(player, "note.bass", 0.6, 0.7);
        return;
    }

    let bypassedRule = false;

    if (!bypass) {
        if (!isInOverworld(player)) {
            player.sendMessage(`${PREFIX}§cสามารถใช้วาปได้เฉพาะในมิติ Overworld เท่านั้น`);
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }

        if (!home) {
            player.sendMessage(
                `${PREFIX}§cคุณยังไม่ได้ตั้งจุด HOME จึงไม่สามารถวาปไป HUB ได้ กรุณาตั้งบ้านด้วย §e/warp:sethome §cก่อน`
            );
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }

        const distance = calculateDistance3D(player.location, home);
        if (distance > settings.homeRadius) {
            player.sendMessage(
                `${PREFIX}§cไม่สามารถวาปไป HUB ได้! คุณต้องอยู่ในรัศมี HOME ไม่เกิน §e${settings.homeRadius} บล็อค §c(ตอนนี้ห่าง §f${formatDistance(distance)} บล็อค§c)`
            );
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }

        const remainingCd = getRemainingTeleportCooldownMs(player, settings);
        if (remainingCd > 0) {
            player.sendMessage(`${PREFIX}§cกรุณารออีก §e${formatDuration(remainingCd)} §cก่อนวาปอีกครั้ง`);
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }
    } else {
        const outOfWorld = !isInOverworld(player);
        const outOfRange = !home || calculateDistance3D(player.location, home) > settings.homeRadius;
        const onCooldown = getRemainingTeleportCooldownMs(player, settings) > 0;
        bypassedRule = outOfWorld || outOfRange || onCooldown;
    }

    const fromDimension = player.dimension;
    const fromLocation = { ...player.location };
    const overworld = world.getDimension(OVERWORLD_ID);

    spawnWarpParticles(fromDimension, fromLocation);

    player.teleport(
        { x: hub.x, y: hub.y, z: hub.z },
        {
            dimension: overworld,
            rotation: { x: hub.rx, y: hub.ry },
            checkForBlocks: false
        }
    );

    setLastTeleport(player, Date.now());
    spawnWarpParticles(overworld, hub);
    playSoundSafe(player, "mob.endermen.portal", 0.7, 1.0);

    const bypassSuffix = bypassedRule ? " §7(OP Bypass)" : "";
    player.sendMessage(`${PREFIX}§aวาปไปยังจุด §bHUB §aเรียบร้อยแล้ว!${bypassSuffix}`);
}

/**
 * Teleport a player to their personal HOME.
 * Requires standing within hubRadius of HUB in Overworld (unless OP Bypass).
 * @param {import("@minecraft/server").Player} player
 */
export function handleWarpToHome(player) {
    const settings = getSettings();
    const hub = getHub();
    const home = getHome(player);
    const bypass = shouldBypass(player, settings);

    if (!home) {
        player.sendMessage(`${PREFIX}§cคุณยังไม่ได้ตั้งจุด HOME กรุณาตั้งบ้านด้วยคำสั่ง §e/warp:sethome §cก่อน`);
        playSoundSafe(player, "note.bass", 0.6, 0.7);
        return;
    }

    let bypassedRule = false;

    if (!bypass) {
        if (!hub) {
            player.sendMessage(
                `${PREFIX}§cยังไม่ได้ตั้งจุด HUB ของเซิร์ฟเวอร์ จึงไม่สามารถตรวจสอบรัศมีได้ กรุณาติดต่อแอดมิน (OP)`
            );
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }

        if (!isInOverworld(player)) {
            player.sendMessage(`${PREFIX}§cสามารถใช้วาปได้เฉพาะในมิติ Overworld เท่านั้น`);
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }

        const distance = calculateDistance3D(player.location, hub);
        if (distance > settings.hubRadius) {
            player.sendMessage(
                `${PREFIX}§cไม่สามารถวาปไป HOME ได้! คุณต้องอยู่ในรัศมี HUB ไม่เกิน §e${settings.hubRadius} บล็อค §c(ตอนนี้ห่าง §f${formatDistance(distance)} บล็อค§c)`
            );
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }

        const remainingCd = getRemainingTeleportCooldownMs(player, settings);
        if (remainingCd > 0) {
            player.sendMessage(`${PREFIX}§cกรุณารออีก §e${formatDuration(remainingCd)} §cก่อนวาปอีกครั้ง`);
            playSoundSafe(player, "note.bass", 0.6, 0.7);
            return;
        }
    } else {
        const outOfWorld = !isInOverworld(player);
        const outOfRange = !hub || calculateDistance3D(player.location, hub) > settings.hubRadius;
        const onCooldown = getRemainingTeleportCooldownMs(player, settings) > 0;
        bypassedRule = outOfWorld || outOfRange || onCooldown;
    }

    const fromDimension = player.dimension;
    const fromLocation = { ...player.location };
    const overworld = world.getDimension(OVERWORLD_ID);

    spawnWarpParticles(fromDimension, fromLocation);

    player.teleport(
        { x: home.x, y: home.y, z: home.z },
        {
            dimension: overworld,
            rotation: { x: home.rx, y: home.ry },
            checkForBlocks: false
        }
    );

    setLastTeleport(player, Date.now());
    spawnWarpParticles(overworld, home);
    playSoundSafe(player, "mob.endermen.portal", 0.7, 1.0);

    const bypassSuffix = bypassedRule ? " §7(OP Bypass)" : "";
    player.sendMessage(`${PREFIX}§aวาปกลับไปยังจุด §eHOME §aของคุณเรียบร้อยแล้ว!${bypassSuffix}`);
}
