// Only the parameters read by GaitController. Values from upstream LocomotionConfig.
export const gaitDefaults = {
  walkSpeed: 1.4,
  runSpeed: 5,
  jogSpeed: 3,
  runStartSpeed: 1.7,
  runTransition: 0.6,
  stepFrequency: 1.9,
  minStepFrequency: 1.4,
  stepLength: 0.8,
  dutyFactor: 0.61,
  jogStepFrequency: 2.9,
  jogStepLength: 1.2,
  jogDutyFactor: 0.35,
  runStepFrequency: 3.2,
  runStepLength: 1.7,
  runDutyFactor: 0.28,
  liftFraction: 0.22,
  plantFraction: 0.08,
  maxTurnPerStep: 60,
}
export type LocomotionConfig = typeof gaitDefaults
