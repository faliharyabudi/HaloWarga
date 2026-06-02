import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Platform } from 'react-native';

export default function AdminLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#34d399',
        tabBarInactiveTintColor: 'rgba(255,255,255,0.3)',
        tabBarStyle: {
          backgroundColor: '#0f0f0f',
          borderTopColor: 'rgba(255,255,255,0.06)',
          height: Platform.OS === 'ios' ? 82 : 60,
          paddingBottom: Platform.OS === 'ios' ? 22 : 8,
        },
        headerStyle: {
          backgroundColor: '#0a0a0a',
          borderBottomColor: 'rgba(255,255,255,0.06)',
          borderBottomWidth: 1,
          elevation: 0,
          shadowOpacity: 0,
        },
        headerTintColor: '#f0fdf4',
        headerTitleStyle: { fontWeight: '700', fontSize: 17 },
      }}>
      <Tabs.Screen
        name="faq"
        options={{
          title: 'Kelola FAQ',
          tabBarIcon: ({ color }) => <Ionicons name="list" size={24} color={color} />,
          tabBarLabel: 'FAQ',
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Riwayat Chat',
          tabBarIcon: ({ color }) => <Ionicons name="time" size={24} color={color} />,
          tabBarLabel: 'Riwayat',
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Pengaturan',
          tabBarIcon: ({ color }) => <Ionicons name="settings" size={24} color={color} />,
          tabBarLabel: 'Pengaturan',
        }}
      />
    </Tabs>
  );
}
