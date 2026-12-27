import type { Step } from './types';
const at = '2027-01-01T00:00:00.000Z', pic = (n: number) => `sample/${n}.jpg`;
/** A made-up walk with drawn pictures, so anyone can feel what a visitor sees. */
export const SAMPLE: { startNote: string; doorNote: string; steps: Step[] } = {
  startNote: 'Get down at the bus stop and look for a green pharmacy.', doorNote: 'Ring once. The bell is slow, and so is my grandfather.',
  steps: [
    { id: 's1', turn: 'left', words: 'The green pharmacy. The lane is just before it.', photo: pic(1), changedAt: at },
    { id: 's2', turn: 'ahead', words: 'The tea stall under a blue sheet.', photo: pic(2), changedAt: at },
    { id: 's3', turn: 'right', words: 'The orange fish on the wall, by the hand pump.', photo: pic(3), changedAt: at },
    { id: 's4', turn: 'in', words: 'The blue gate, number 27. It is never locked.', photo: pic(4), changedAt: at },
    { id: 's5', turn: 'up', words: 'The outside stairs. One floor.', photo: pic(5), changedAt: at },
    { id: 's6', turn: 'stop', words: 'The yellow door, 27 B.', photo: pic(6), changedAt: at },
  ],
};
