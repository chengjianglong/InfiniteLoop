import { it } from 'vitest';
import { improves } from './improves';

it('one policy improves on every robot and task (seed 1)', () => improves(1), 120_000);
