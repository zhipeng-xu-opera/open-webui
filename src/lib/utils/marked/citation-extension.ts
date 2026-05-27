export function citationExtension() {
	return {
		name: 'citation',
		level: 'inline' as const,

		start(src: string) {
			// Trigger on any [source:number] or [source:number#suffix]
			return src.search(/\[source:\d/);
		},

		tokenizer(src: string) {
			// Avoid matching footnotes
			if (/^\[\^/.test(src)) return;

			// Match ONE OR MORE adjacent [source:1], [source:1,2], or [source:1#foo] blocks
			// Example matched: "[source:1][source:2,3][source:4#bar]"
			// We allow: source: prefix per block, digits, commas, spaces, and # followed by non-control chars
			const rule =
				/^(\[(?:source:)\d+(?:#[^,\]\s]+)?(?:,\s*(?:source:)?\d+(?:#[^,\]\s]+)?)*\])+/;
			const match = rule.exec(src);
			if (!match) return;

			const raw = match[0];

			// Extract ALL bracket groups inside the big match
			const groupRegex = /\[([^\]]+)\]/g;
			const ids: number[] = [];
			const citationIdentifiers: string[] = [];
			let m: RegExpExecArray | null;

			while ((m = groupRegex.exec(raw))) {
				// m[1] is the content inside brackets, e.g. "source:1, 2#foo"
				const parts = m[1].split(',').map((p) => p.trim());

				parts.forEach((part) => {
					// Match [source:1], [source:1#foo], or bare [1] inside the group
					const match = /^(?:source:)?(\d+)(?:#(.+))?$/.exec(part);
					if (match) {
						const index = parseInt(match[1], 10);
						if (!isNaN(index)) {
							ids.push(index);
							// Store the identifier without the source: prefix (e.g. "1#foo" or "1")
							citationIdentifiers.push(part.replace(/^source:/, ''));
						}
					}
				});
			}

			if (ids.length === 0) return;

			return {
				type: 'citation',
				raw,
				ids, // merged list of integers for legacy title lookup
				citationIdentifiers // merged list of full identifiers for granular targeting
			};
		},

		renderer(token: any) {
			// fallback text
			return token.raw;
		}
	};
}

export default function () {
	return {
		extensions: [citationExtension()]
	};
}
