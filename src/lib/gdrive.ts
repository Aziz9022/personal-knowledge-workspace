/**
 * Optional Phase 7 module: Manual & Device-Aware Google Drive Backup
 * Uses Google Identity Services (GIS) in-browser OAuth2 implicit/token flow
 * with minimal `drive.file` scope. No client secrets are stored in this repo;
 * the user supplies their own public Google OAuth Client ID in Settings.
 */

export interface DriveBackupFileSummary {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
  appProperties?: {
    deviceId?: string;
    noteCount?: string;
    createdAt?: string;
  };
}

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityServices(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requires a browser.'));
  }
  const win = window as unknown as { google?: { accounts?: { oauth2?: unknown } } };
  if (win.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services script. Check network/offline status.'));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

export async function requestGoogleAccessToken(clientId: string): Promise<string> {
  if (!clientId.trim()) {
    throw new Error('Google OAuth Client ID is required in Settings -> Data Management.');
  }
  await loadGoogleIdentityServices();

  const win = window as unknown as {
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  };

  return new Promise((resolve, reject) => {
    const tokenClient = win.google.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error || 'Google authentication was cancelled or failed.'));
        } else {
          resolve(resp.access_token);
        }
      },
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

export async function uploadBackupToGoogleDrive(
  accessToken: string,
  filename: string,
  encryptedBackupJson: string,
  metadata: { deviceId: string; noteCount: number; createdAt: number },
): Promise<DriveBackupFileSummary> {
  const fileMetadata = {
    name: filename,
    mimeType: 'application/json',
    appProperties: {
      app: 'personal-knowledge-workspace',
      deviceId: metadata.deviceId,
      noteCount: String(metadata.noteCount),
      createdAt: String(metadata.createdAt),
    },
  };

  const boundary = 'pkw_drive_boundary_' + Math.random().toString(36).slice(2);
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(fileMetadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json\r\n\r\n' +
    `${encryptedBackupJson}\r\n` +
    `--${boundary}--`;

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size,appProperties',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Drive upload failed (${response.status}): ${errText}`);
  }

  return (await response.json()) as DriveBackupFileSummary;
}

export async function listDriveBackups(
  accessToken: string,
): Promise<DriveBackupFileSummary[]> {
  const q = encodeURIComponent(
    "trashed = false and name contains '.knowledgebackup'",
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=20&fields=files(id,name,modifiedTime,size,appProperties)`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to list Google Drive backups (${response.status}): ${errText}`);
  }
  const data = (await response.json()) as { files?: DriveBackupFileSummary[] };
  return data.files ?? [];
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string,
): Promise<string> {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to download Google Drive backup (${response.status}): ${errText}`);
  }
  return response.text();
}
