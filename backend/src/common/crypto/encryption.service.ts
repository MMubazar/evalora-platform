import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { AppConfigService } from '../../config/app-config.service';

export interface EncryptedPayload {
  /** Identifier of the key used, enabling rotation. */
  keyId: string;
  iv: string;
  authTag: string;
  ciphertext: string;
}

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;

/**
 * AES-256-GCM authenticated encryption for secrets at rest (provider API keys, MCP headers,
 * webhook secrets). Associated data binds a ciphertext to its owner (e.g. workspace id) so a
 * ciphertext copied into another workspace fails to decrypt.
 */
@Injectable()
export class EncryptionService {
  private readonly keys: Map<string, Buffer>;
  private readonly activeKeyId: string;

  constructor(config: AppConfigService) {
    const keys = config.get('ENCRYPTION_KEYS');
    this.keys = new Map(keys.map((k) => [k.id, k.key]));
    this.activeKeyId = keys[0].id;
  }

  encrypt(plaintext: string, associatedData: string): EncryptedPayload {
    const key = this.keys.get(this.activeKeyId);
    if (!key) throw new Error('Active encryption key missing');
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    cipher.setAAD(Buffer.from(associatedData, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return {
      keyId: this.activeKeyId,
      iv: iv.toString('base64'),
      authTag: cipher.getAuthTag().toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  decrypt(payload: EncryptedPayload, associatedData: string): string {
    const key = this.keys.get(payload.keyId);
    if (!key) throw new Error(`Unknown encryption key id "${payload.keyId}"`);
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(payload.iv, 'base64'));
    decipher.setAAD(Buffer.from(associatedData, 'utf8'));
    decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  /** True when the payload was encrypted with a non-active key and should be re-encrypted. */
  needsRotation(payload: EncryptedPayload): boolean {
    return payload.keyId !== this.activeKeyId;
  }
}
