import { motion } from 'framer-motion';
import HeroSection from '../components/home/HeroSection.jsx';
import StatsSection from '../components/home/StatsSection.jsx';
import FeaturesSection from '../components/home/FeaturesSection.jsx';

export default function Home() {
  return (
    <motion.main initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
      <HeroSection />
      <StatsSection />
      <FeaturesSection />
    </motion.main>
  );
}
