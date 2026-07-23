import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { ThemeProvider } from '@/components/ThemeProvider';
import NotFound from '@/pages/not-found';

import { Dashboard } from '@/pages/Dashboard';
import { LengthExtension } from '@/pages/LengthExtension';
import { BirthdayBound } from '@/pages/BirthdayBound';
import { PreimageResistance } from '@/pages/PreimageResistance';
import { MerkleDamgard } from '@/pages/MerkleDamgard';
import { TimingAttacks } from '@/pages/TimingAttacks';
import { Quantum } from '@/pages/Quantum';
import HashCracker from '@/pages/HashCracker';
import RngAttack from '@/pages/RngAttack';

const queryClient = new QueryClient();

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/cracker" component={HashCracker} />
      <Route path="/length-extension" component={LengthExtension} />
      <Route path="/birthday" component={BirthdayBound} />
      <Route path="/preimage" component={PreimageResistance} />
      <Route path="/merkle-damgard" component={MerkleDamgard} />
      <Route path="/timing" component={TimingAttacks} />
      <Route path="/quantum" component={Quantum} />
      <Route path="/rng-attack" component={RngAttack} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
