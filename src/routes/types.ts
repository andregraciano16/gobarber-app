import type { NativeStackScreenProps } from '@react-navigation/native-stack';

export type AuthStackParamList = {
  SignIn: undefined;
  SignUp: undefined;
  ForgotPassword: { email?: string } | undefined;
};

export type AppStackParamList = {
  Dashboard: undefined;
  CreateAppointment: { providerId: string };
  // epoch em ms do dia e hora escolhidos, lidos como relógio local: exibe a
  // hora da barbearia e não é o instante real do agendamento.
  AppointmentCreated: { date: number };
  Profile: undefined;
  DeleteAccount: undefined;
  MyAppointments: undefined;
};

export type AuthScreenProps<T extends keyof AuthStackParamList> =
  NativeStackScreenProps<AuthStackParamList, T>;

export type AppScreenProps<T extends keyof AppStackParamList> =
  NativeStackScreenProps<AppStackParamList, T>;
