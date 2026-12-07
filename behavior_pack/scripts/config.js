/**
 * HubAndHomeTeleport - Minecraft Bedrock Addon
 * Author: สัพพัญญู คำตุ้ม
 * Repository: https://github.com/sapphanyu/HubAndHomeTeleport-addon
 * Copyright (c) 2026 สัพพัญญู คำตุ้ม. All Rights Reserved.
 */

export const OVERWORLD_ID = "minecraft:overworld";

export const PREFIX = "§6[Warp] §r";

export const PROP_KEYS = Object.freeze({
    HUB: "hht:hub",
    SETTINGS: "hht:settings",
    HOME: "hht:home",
    LAST_SET_HOME: "hht:lastSetHome",
    LAST_TELEPORT: "hht:lastTeleport"
});

export const DEFAULT_SETTINGS = Object.freeze({
    hubRadius: 5,
    homeRadius: 5,
    setHomeCooldownMinutes: 30,
    teleportCooldownSeconds: 5,
    opBypass: true
});

export const LIMITS = Object.freeze({
    MIN_RADIUS: 1,
    MAX_RADIUS: 500,
    MIN_SETHOME_COOLDOWN_MINUTES: 0,
    MAX_SETHOME_COOLDOWN_MINUTES: 10080,
    MIN_TELEPORT_COOLDOWN_SECONDS: 0,
    MAX_TELEPORT_COOLDOWN_SECONDS: 3600
});

export const ZONE_CHECK_INTERVAL_TICKS = 10;
export const ZONE_ACTIONBAR_REFRESH_TICKS = 40;

/**
 * Format coordinates cleanly for display in chat and UI.
 * @param {{ x: number, y: number, z: number }} point
 * @returns {string}
 */
export function formatCoords(point) {
    return `X: ${Math.floor(point.x)}, Y: ${Math.floor(point.y)}, Z: ${Math.floor(point.z)}`;
}

/**
 * Format distance to 1 decimal place.
 * @param {number} distance
 * @returns {string}
 */
export function formatDistance(distance) {
    return distance.toFixed(1);
}

/**
 * Format milliseconds into readable Thai duration.
 * @param {number} remainingMs
 * @returns {string}
 */
export function formatDuration(remainingMs) {
    const totalSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const parts = [];
    if (hours > 0) parts.push(`${hours} ชั่วโมง`);
    if (minutes > 0) parts.push(`${minutes} นาที`);
    if (seconds > 0 || parts.length === 0) parts.push(`${seconds} วินาที`);
    return parts.join(" ");
}
