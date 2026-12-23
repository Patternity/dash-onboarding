export function renderEvent(document, bounds, size, mascot, selection, signal, layerIndex) {
    const view = document.defaultView;
    const layer = document.createElement('div');
    layer.dataset.microMascotLayer = selection.habitat;
    layer.setAttribute('aria-hidden', 'true');
    layer.inert = true;
    Object.assign(layer.style, {
        position: 'fixed', pointerEvents: 'none', overflow: 'hidden', contain: 'strict', zIndex: String(layerIndex),
        left: bounds.left + 'px', top: bounds.top + 'px', width: bounds.width + 'px', height: bounds.height + 'px',
    });
    const mover = document.createElement('div');
    const figure = mascot.render(document);
    if (figure.namespaceURI !== 'http://www.w3.org/2000/svg' || figure.localName !== 'svg' || figure.isConnected) {
        throw new TypeError('Mascot render must return a fresh SVG root');
    }
    Object.assign(mover.style, {
        position: 'absolute', left: '0', top: '0', width: size.width + 'px', height: size.height + 'px',
        visibility: 'hidden', pointerEvents: 'none',
    });
    figure.setAttribute('focusable', 'false');
    figure.setAttribute('aria-hidden', 'true');
    Object.assign(figure.style, { display: 'block', width: '100%', height: '100%', pointerEvents: 'none' });
    mover.append(figure);
    layer.append(mover);
    const animations = new Set();
    const timers = new Map();
    let currentPose;
    const transform = ({ x, y }) => {
        if (!Number.isFinite(x) || !Number.isFinite(y))
            throw new TypeError('Invalid motion point');
        return `translate(${x}px, ${y}px)`;
    };
    function show(facing) {
        signal.throwIfAborted();
        figure.style.scale = facing && facing !== (mascot.facing ?? 'right') ? '-1 1' : '1 1';
        mover.style.visibility = 'visible';
    }
    function dispose() {
        layer.remove();
        for (const animation of animations)
            animation.cancel();
        animations.clear();
        for (const [timer, reject] of timers) {
            view.clearTimeout(timer);
            reject(signal.reason ?? new DOMException('Activity finished', 'AbortError'));
        }
        timers.clear();
    }
    const context = {
        selection, signal, size: Object.freeze({ ...size }), area: Object.freeze({ width: bounds.width, height: bounds.height }),
        place(point, facing) {
            show(facing);
            mover.style.transform = transform(point);
        },
        async move(points, { duration, easing = 'linear', facing }) {
            if (!points.length || !Number.isFinite(duration) || duration < 0)
                throw new RangeError('Invalid motion');
            show(facing);
            const frames = points.map(point => ({ transform: transform(point) }));
            mover.style.transform = frames.at(-1).transform;
            const animation = mover.animate(frames, { duration, easing });
            animations.add(animation);
            try {
                await animation.finished;
            }
            finally {
                animation.cancel();
                animations.delete(animation);
            }
            signal.throwIfAborted();
        },
        pose(name) {
            signal.throwIfAborted();
            currentPose?.cancel();
            const pose = mascot.poses && Object.hasOwn(mascot.poses, name) ? mascot.poses[name] : undefined;
            if (!pose)
                return;
            const target = pose.selector ? figure.querySelector(pose.selector) : figure;
            if (!target)
                return;
            const animation = target.animate(pose.keyframes, pose.timing);
            currentPose = animation;
            animations.add(animation);
            void animation.finished.then(() => animations.delete(animation), () => animations.delete(animation));
        },
        wait(ms) {
            signal.throwIfAborted();
            if (!Number.isFinite(ms) || ms < 0)
                throw new RangeError('Invalid wait duration');
            return new Promise((resolve, reject) => {
                const timer = view.setTimeout(() => { timers.delete(timer); resolve(); }, ms);
                timers.set(timer, reject);
            });
        },
    };
    document.body.append(layer);
    return { context, layer, dispose };
}
//# sourceMappingURL=motion.js.map