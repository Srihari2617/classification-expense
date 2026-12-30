import { AnimatePresence, motion } from 'motion/react';
import { HelpCircle } from 'lucide-react';
import { formatINR, getCategoryMeta } from '../constants.js';

export default function FlyingReceipt({ receipts, onLand }) {
  return (
    <AnimatePresence>
      {receipts.map((item) => {
        const meta = item.isUncertain ? null : getCategoryMeta(item.category);
        const badgeColor = item.isUncertain ? '#F59E0B' : meta.color;
        const Icon = item.isUncertain ? HelpCircle : meta.icon;

        const width = 210;
        const height = 96;
        const startX = item.fromRect.left + item.fromRect.width / 2 - width / 2;
        const startY = item.fromRect.top + item.fromRect.height / 2 - 12;
        const endX = item.toRect.left + item.toRect.width / 2 - width / 2;
        const endY = item.toRect.top + item.toRect.height / 2 - height / 2;

        // Arc slightly upward before dropping smoothly into the jar/tray
        const midX = startX + (endX - startX) * 0.45;
        const midY = Math.min(startY, endY) - 68;
        const tilt = endX >= startX ? 11 : -11;

        return (
          <motion.div
            key={item.id}
            className="flying-receipt"
            aria-hidden="true"
            initial={{
              x: startX,
              y: startY,
              scale: 0.72,
              rotate: -4,
              opacity: 0,
            }}
            animate={{
              x: [startX, startX, midX, endX],
              y: [startY, startY + 26, midY, endY],
              scale: [0.72, 1, 0.86, 0.28],
              rotate: [-4, 0, tilt, tilt * 0.4],
              opacity: [0, 1, 1, 0],
            }}
            transition={{
              duration: 0.82,
              times: [0, 0.2, 0.56, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            onAnimationComplete={() => onLand(item.id)}
          >
            <div className="receipt-flight-head">
              <span>Receipt</span>
              <span
                className="receipt-flight-badge"
                style={{ backgroundColor: badgeColor }}
              >
                <Icon size={10} />
                {item.isUncertain ? 'Not sure' : meta.label}
              </span>
            </div>
            <div className="receipt-flight-note">{item.note}</div>
            <div className="receipt-flight-amt">
              {item.amount !== null && item.amount !== undefined
                ? formatINR(item.amount)
                : 'No amt'}
            </div>
          </motion.div>
        );
      })}
    </AnimatePresence>
  );
}
