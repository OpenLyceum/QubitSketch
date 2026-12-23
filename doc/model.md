# QubitSketch — Model

The circuit and its readouts describe the same quantum register. See the
[implementation notes](implementation-notes.md) for how the editor enforces the gate rules.

## Overview

On the circuit screen, place gates on 1–5 wires (initially 3) in up to 8 columns.
The probability bars, complex amplitudes and individual Bloch spheres show the result.
Inspect stops after a chosen number of columns, including zero for the input state.
Live returns to the end of the circuit. Measure adds one sample to a histogram of the
displayed state.

## Reading the register

The initial state is $|0\ldots0\rangle$. For $n$ visible wires the state is

$$
|\psi\rangle = \sum_{k=0}^{2^n-1}\alpha_k |k\rangle,\qquad
p_k=|\alpha_k|^2,\qquad \sum_k p_k=1.
$$

Wire 0 is the rightmost digit of a displayed ket and contributes 1 to the index when
set. For example, applying X to wire 0 of the initial three-wire register gives
$|001\rangle$. Hiding a wire removes its operations from the calculation. Showing it
again restores them, including any controls on that wire.

## Gates and columns

Columns act from left to right. Each replaces $|\psi\rangle$ by $U|\psi\rangle$.

- Independent gates on different wires in a column commute. The fixed gates are H,
  X, Y, Z, S, T, S†, T† and √X. S and T multiply the amplitude for the target's
  $|1\rangle$ component by $i$ and $e^{i\pi/4}$ respectively. Their daggers reverse those phases.
- Rotations use $R_A(\theta)=\cos(\theta/2)I-i\sin(\theta/2)A$ for $A=X,Y,Z$.
  The inspector spans −360° to 360°, since a full turn flips a sign that a controlled
  rotation makes visible, and a new rotation starts at 90° ($\pi/2$ radians).
- A filled control requires 1 and an open control requires 0. The single target acts
  only where all conditions hold. X with one filled control gives CNOT, with two it
  gives Toffoli. Controls without a visible target leave the state unchanged.
- Two SWAP marks exchange the wires and occupy the column alone. A lone mark has no
  effect. Controlled SWAP is unavailable.

## Bloch spheres and measurement

For a particular wire, pair amplitudes $a,b$ with identical other bits and target
bits 0 and 1 respectively. The Bloch vector sums these contributions over all pairs,

$$
(\langle X\rangle,\langle Y\rangle,\langle Z\rangle)
=\sum_{\rm pairs}(2\operatorname{Re}(a^*b),2\operatorname{Im}(a^*b),|a|^2-|b|^2).
$$

Because the whole register is pure, a vector strictly shorter than unity indicates
entanglement with the rest of the register. In the Bell state
$(|00\rangle+|11\rangle)/\sqrt 2$ both vectors vanish, yet the two bits always agree.

Measure samples an entire bit string with probability $p_k$. Repeated shots leave
the state intact. Editing, changing the wire count or moving the inspect cursor
recomputes the probabilities and clears the tally.

## Bell inequality example

The example measures the Bell pair after $R_y(a)$ and $R_y(b)$. The two bits then have
correlation $P(\text{same})-P(\text{different})=\cos(a-b)$. With $a=22.5°$ and
$b=-22.5°$ this is $0.707$, so $|00\rangle$ and $|11\rangle$ each have probability 42.7%.
A full CHSH test combines four such settings. Quantum mechanics reaches
$2\sqrt2\approx2.83$, while any local classical model stays at or below 2.

## Simplifications and assumptions

The calculation uses up to 32 complex amplitudes and ideal unitary gates. It omits
decoherence, gate and detector errors, and collapse during the circuit. A common
phase can change the displayed amplitudes without changing any probability or
Bloch vector. The OpenQASM 2.0 subset ignores measurement instructions on import
and can omit unsupported controlled operations on export.

## References

- M. A. Nielsen and I. L. Chuang, *Quantum Computation and Quantum Information*, chapters 1–2.
- Craig Gidney, [Quirk](https://github.com/Strilanc/Quirk), the inspiration for the circuit editor.
