// shared/pos/feedback.ts — a distinct sound for scan OK, not found and error
// (Frontend-Build.md §6.8). Plain WebAudio: no asset files, works offline.
"use client";

let ctx: AudioContext | undefined;

export function beep(kind: "ok" | "notfound" | "error") {
	try {
		ctx ??= new AudioContext();
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		const [freq, ms, type] = kind === "ok" ? [1100, 70, "sine"] : kind === "notfound" ? [330, 220, "square"] : [180, 380, "sawtooth"];
		o.frequency.value = freq as number;
		o.type = type as OscillatorType;
		g.gain.value = 0.12;
		o.connect(g).connect(ctx.destination);
		o.start();
		o.stop(ctx.currentTime + (ms as number) / 1000);
	} catch {
		/* audio blocked until first interaction: fine */
	}
}
