import { it } from 'vitest';
import { improves } from './improves';

it('one policy improves on every robot and task (seed 2)', () => improves(2), 120_000);
