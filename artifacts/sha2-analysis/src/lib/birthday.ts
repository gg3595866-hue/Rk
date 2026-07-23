export function calculateCollisionProbability(numHashes: number, bitLength: number): number {
  if (numHashes <= 1) return 0;
  
  // P ≈ 1 - e^(-n(n-1) / 2^(b+1))
  // For large b, we need to handle exponents carefully to avoid underflow to 0 or infinity
  // b=256: 2^257 is larger than JS Max Safe Integer. We compute in log space.
  
  const log2_pairs = 2 * Math.log2(numHashes) - 1; // approx log2(n(n-1)/2)
  const log2_space = bitLength;
  const diff = log2_pairs - log2_space;
  
  // if pairs << space, prob is approx pairs/space
  // P ≈ n^2 / 2^(b+1)
  if (diff < -50) {
    return Math.pow(2, diff);
  }
  
  const exponent = -Math.pow(2, diff);
  return 1 - Math.exp(exponent);
}

// Generates points for the probability curve
export function generateProbabilityCurve(bitLength: number) {
  // Center around 2^(bitLength/2) which is the birthday bound
  const centerLog = bitLength / 2;
  const points = [];
  
  for (let i = centerLog - 10; i <= centerLog + 5; i += 0.5) {
    if (i < 0) continue;
    
    // n = 2^i
    const logN = i;
    const diff = (2 * logN - 1) - bitLength;
    
    let prob = 0;
    if (diff > 5) {
      prob = 1;
    } else if (diff < -50) {
      prob = Math.pow(2, diff);
    } else {
      prob = 1 - Math.exp(-Math.pow(2, diff));
    }
    
    points.push({
      logN: Number(logN.toFixed(1)),
      nLabel: `2^${logN.toFixed(1)}`,
      probability: prob * 100 // as percentage
    });
  }
  
  return points;
}
