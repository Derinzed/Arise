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
        '/system/adminBootstrap',
        '/usernames/{usernameLower}',
        '/admins/{adminUid}',
        '/hunters/{hunterId}',
        '/hunters/{hunterId}/monthlyPlans/{planId}',
        '/hunters/{hunterId}/gates/{gateId}',
      ])
    );

    expect(rules).toContain('match /system/adminBootstrap');
    expect(rules).toContain('match /usernames/{usernameLower}');
    expect(rules).toContain('match /admins/{adminUid}');
    expect(rules).toContain('match /hunters/{hunterId}');
    expect(rules).toContain('match /monthlyPlans/{planId}');
    expect(rules).toContain('match /gates/{gateId}');
  });

  it('enforces atomic one-time admin bootstrap lock, shadow field guards, server timestamps, and terminal plan locking', () => {
    // Password-only traditional auth & zero email-string admin bypass
    expect(rules).toContain("request.auth.token.firebase.sign_in_provider == 'password'");
    expect(rules).not.toContain('WWJD144000@gmail.com');

    // One-time atomic bootstrap lock via existsAfter / getAfter and immutable /system/adminBootstrap
    expect(rules).toContain('!isAdminClaimed()');
    expect(rules).toContain('existsAfter(/databases/$(database)/documents/system/adminBootstrap)');
    expect(rules).toContain('existsAfter(/databases/$(database)/documents/admins/$(request.auth.uid))');
    expect(rules).toContain('allow update, delete: if false;');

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

    // Separated create-time full key guard and update-time affectedKeys allowlist
    expect(rules).toContain('function isValidNewHunterKeys(');
    expect(rules).toContain('function isValidDungeonMap(');
    expect(rules).toContain('function isValidSavedGate(');
    expect(rules).toContain('function isValidStaminaMap(');
    expect(rules).toContain('incoming().seed == existing().seed');
    expect(rules).toContain('equippedExplorationAbilityIds');
    expect(rules).toContain('equippedCombatAbilityIds');
    expect(rules).toContain('equipmentType');
    expect(rules).toContain("affectedKeys().hasOnly(['days', 'offDays', 'updatedAt'])");
  });

  it('validates username and password inputs against Dirty Dozen injection/bounds payloads', () => {
    expect(validateUsernameInput('jin_woo-01')).toBeNull();
    expect(validateUsernameInput('admin')).toBeNull();
    expect(validateUsernameInput('ab')).not.toBeNull(); // too short
    expect(validateUsernameInput('a'.repeat(40))).not.toBeNull(); // too long
    expect(validateUsernameInput('../admin')).not.toBeNull(); // path traversal chars
    expect(validateUsernameInput('bad user!')).not.toBeNull(); // illegal chars

    expect(validatePasswordInput('hunter123')).toBeNull();
    expect(validatePasswordInput('12345')).not.toBeNull(); // too short
  });
});
