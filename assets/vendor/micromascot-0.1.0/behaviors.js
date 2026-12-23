export function runner({ direction = 'right', duration = 1700 } = {}) {
    return {
        habitats: ['horizontal-path', 'decorative-region'],
        async run({ area, size, move, pose }) {
            const y = area.height - size.height;
            const points = [{ x: -size.width, y }, { x: area.width, y }];
            pose('run');
            await move(direction === 'right' ? points : points.reverse(), { duration, facing: direction });
        },
    };
}
export function peekaboo({ hold = 850, duration = 300 } = {}) {
    return {
        habitats: ['button-hideout', 'decorative-region'],
        async run({ area, size, move, pose, wait }) {
            const y = (area.height - size.height) / 2;
            const hidden = { x: -size.width, y };
            const shown = { x: -size.width * .23, y };
            await move([hidden, shown], { duration, easing: 'ease-out', facing: 'right' });
            pose('wave');
            await wait(hold);
            await move([shown, hidden], { duration, easing: 'ease-in', facing: 'right' });
        },
    };
}
export function headingVisitor({ hold = 600, duration = 580 } = {}) {
    return {
        habitats: ['heading', 'decorative-region'],
        async run({ area, size, move, pose, wait }) {
            const floor = area.height - size.height;
            const ledge = Math.min(area.width * .27, area.width - size.width);
            const jumpHeight = Math.min(floor, size.height * .25);
            pose('walk');
            await move([{ x: -size.width, y: floor }, { x: ledge / 2, y: floor - jumpHeight }, { x: ledge, y: floor }], { duration, easing: 'ease-out', facing: 'right' });
            pose('wave');
            await wait(hold);
            pose('walk');
            await move([{ x: ledge, y: floor }, { x: area.width, y: floor }], { duration: duration * 1.5, facing: 'right' });
        },
    };
}
//# sourceMappingURL=behaviors.js.map