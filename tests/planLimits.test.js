let getPlanLimits;

beforeAll(async () => {
  const mod = await import('../controllers/user/PlanController.js');
  getPlanLimits = mod.getPlanLimits;
});

describe.skip('getPlanLimits', () => {
  test('returns free limits for free', () => {
    const limits = getPlanLimits('free');
    expect(limits.dailyLikes).toBe(10);
    expect(limits.dailySuperLikes).toBe(1);
    expect(limits.unlimitedSwipes).toBe(false);
  });

  test('returns premium limits for premium', () => {
    const limits = getPlanLimits('premium');
    expect(limits.dailyLikes).toBe(50);
    expect(limits.dailySuperLikes).toBe(5);
    expect(limits.unlimitedSwipes).toBe(true);
  });

  test('returns unlimited for gold', () => {
    const limits = getPlanLimits('gold');
    expect(limits.dailyLikes).toBe(-1);
    expect(limits.dailySuperLikes).toBe(-1);
    expect(limits.unlimitedSwipes).toBe(true);
  });
});