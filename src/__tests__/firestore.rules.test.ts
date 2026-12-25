import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { validatePasswordInput, validateUsernameInput } from '../firebase/authService';

describe('Firestore Security Rules & Blueprint Contract (Security TDD)', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
    entities: Record<string, unknown>;
    firestore: Record<string, { schema: { $ref: string } }>;
  };

  it('enforces global default-deny safety net and rules_version 2', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    expect(Object.keys(blueprint.firestore)).toEqual(
      expect.arrayContaining([
        '/usernames/{usernameLower}',
        '/admins/{adminUid}',
        '/hunters/{hunterId}',
        '/hunters/{hunterId}/monthlyPlans/{planId}',
      ])
    );

    expect(rules).toContain('match /usernames/{usernameLower}');
    expect(rules).toContain('match /admins/{adminUid}');
    expect(rules).toContain('match /hunters/{hunterId}');
    expect(rules).toContain('match /monthlyPlans/{planId}');
  });

  it('blocks email spoofing, shadow fields, client timestamp forgery, and terminal plan tampering', () => {
    // Email spoofing guard: admin email check MUST verify email_verified == true
    expect(rules).toContain("request.auth.token.email == 'WWJD144000@gmail.com'");
    expect(rules).toContain('request.auth.token.email_verified == true');

    // Shadow field guard: hasOnly + affectedKeys().hasOnly()
    expect(rules).toContain('data.keys().hasOnly(');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly(');

    // Temporal integrity: strict server timestamp enforcement
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');

    // Terminal state lock on completed monthly plans
    expect(rules).toContain("existing().status != 'completed'");

    // PII isolation: hunters list restricted strictly to admins
    expect(rules).toMatch(/match \/hunters\/\{hunterId\}[\s\S]*?allow list: if isAdmin\(\);/);
  });

  it('validates username and password inputs against Dirty Dozen injection/bounds payloads', () => {
    expect(validateUsernameInput('jin_woo-01')).toBeNull();
    expect(validateUsernameInput('ab')).not.toBeNull(); // too short
    expect(validateUsernameInput('a'.repeat(40))).not.toBeNull(); // too long
    expect(validateUsernameInput('../admin')).not.toBeNull(); // path traversal chars
    expect(validateUsernameInput('bad user!')).not.toBeNull(); // illegal chars

    expect(validatePasswordInput('hunter123')).toBeNull();
    expect(validatePasswordInput('12345')).not.toBeNull(); // too short
  });
});
