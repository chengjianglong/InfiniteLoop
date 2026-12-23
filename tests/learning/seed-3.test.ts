import { it } from 'vitest';
import { improves } from './improves';

it('one policy improves on every robot and task (seed 3)', () => improves(3), 120_000);
