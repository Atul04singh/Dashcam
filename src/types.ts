/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Resolution = '720p' | '1080p' | '4k';

export interface GPSData {
  latitude: number;
  longitude: number;
  speed: number | null; // in m/s
  timestamp: number;
}

export interface BurstImage {
  id: string;
  blob: Blob;
  timestamp: number;
  gps: GPSData;
}

export interface Recording {
  id: string;
  type: 'video' | 'image' | 'incident';
  blob?: Blob; // Present for video and single image
  burstImages?: BurstImage[]; // Present for incident
  duration: number; // ms, 0 for images
  timestamp: number;
  resolution: Resolution;
  gpsLogs: GPSData[]; // Full log for video, or one-off for single image
  thumbnail: string;
}

export interface StorageConfig {
  dbName: string;
  storeName: string;
  version: number;
}
