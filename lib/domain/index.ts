/**
 * Domain layer entry point.
 *
 * Importing this module asserts the compliance configuration is internally
 * consistent, so an inconsistent deploy fails at startup rather than in front of
 * a customer.
 */
import { assertComplianceInvariants } from '@/config/compliance';

assertComplianceInvariants();

export * from './enums';
export * from './money';
export * from './transitions';
export * from './gates';
