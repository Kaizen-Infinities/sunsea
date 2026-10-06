import { useState, useEffect, useCallback } from "react";
import { useSocket } from "../providers/SocketProvider";
import { salesRepService } from "../services/salesRepService";
import type { AllocatedCustomer } from "../types/salesRep.types";

export const useCustomersBySalesRep = (salesRepId?: string | null) => {
  const { socket } = useSocket();
  const [customers, setCustomers] = useState<AllocatedCustomer[]>([]);
  const [loading, setLoading] = useState(false);

  const loadRepCustomers = useCallback(async () => {
    if (!salesRepId) {
      setCustomers([]);
      return;
    }
    setLoading(true);
    try {
      const data = await salesRepService.fetchAllocatedCustomers(salesRepId);
      setCustomers(data);
    } catch {
      setCustomers([]);
    } finally {
      setLoading(false);
    }
  }, [salesRepId]);

  useEffect(() => {
    loadRepCustomers();
  }, [loadRepCustomers]);

  useEffect(() => {
    if (!socket || !salesRepId) return;

    const handleRepUpdate = (payload?: any) => {
      if (!payload?.id || payload.id === salesRepId) {
        loadRepCustomers();
      }
    };

    socket.on("salesRep:updated", handleRepUpdate);
    return () => {
      socket.off("salesRep:updated", handleRepUpdate);
    };
  }, [socket, salesRepId, loadRepCustomers]);

  return {
    customers,
    loading,
    refresh: loadRepCustomers,
  };
};

export default useCustomersBySalesRep;

