export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      audit_events: {
        Row: {
          action: string;
          actor_profile_id: string | null;
          after_data: Json | null;
          before_data: Json | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_profile_id?: string | null;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: number;
        };
        Update: {
          action?: string;
          actor_profile_id?: string | null;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_profile_id_fkey";
            columns: ["actor_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      banners: {
        Row: {
          created_at: string;
          cta_href: string | null;
          cta_label: string | null;
          end_at: string | null;
          id: string;
          image_path_desktop: string;
          image_path_mobile: string | null;
          is_active: boolean;
          sort_order: number;
          start_at: string | null;
          subtitle: string | null;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          cta_href?: string | null;
          cta_label?: string | null;
          end_at?: string | null;
          id?: string;
          image_path_desktop: string;
          image_path_mobile?: string | null;
          is_active?: boolean;
          sort_order?: number;
          start_at?: string | null;
          subtitle?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          cta_href?: string | null;
          cta_label?: string | null;
          end_at?: string | null;
          id?: string;
          image_path_desktop?: string;
          image_path_mobile?: string | null;
          is_active?: boolean;
          sort_order?: number;
          start_at?: string | null;
          subtitle?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      business_settings: {
        Row: {
          description: string | null;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          description?: string | null;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "business_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      categories: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          image_path: string | null;
          is_active: boolean;
          meta_description: string | null;
          meta_title: string | null;
          name_en: string;
          name_ta: string | null;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          meta_description?: string | null;
          meta_title?: string | null;
          name_en: string;
          name_ta?: string | null;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          image_path?: string | null;
          is_active?: boolean;
          meta_description?: string | null;
          meta_title?: string | null;
          name_en?: string;
          name_ta?: string | null;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      checkout_reservation_combo_components: {
        Row: {
          component_product_id: string;
          created_at: string;
          id: string;
          reservation_item_id: string;
          reserved_g: number;
        };
        ComputedFields: never;
        Insert: {
          component_product_id: string;
          created_at?: string;
          id?: string;
          reservation_item_id: string;
          reserved_g: number;
        };
        Update: {
          component_product_id?: string;
          created_at?: string;
          id?: string;
          reservation_item_id?: string;
          reserved_g?: number;
        };
        Relationships: [
          {
            foreignKeyName: "checkout_reservation_combo_components_component_product_id_fkey";
            columns: ["component_product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservation_combo_components_component_product_id_fkey";
            columns: ["component_product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
          {
            foreignKeyName: "checkout_reservation_combo_components_reservation_item_id_fkey";
            columns: ["reservation_item_id"];
            isOneToOne: false;
            referencedRelation: "checkout_reservation_items";
            referencedColumns: ["id"];
          },
        ];
      };
      checkout_reservation_items: {
        Row: {
          cleaning_charge_paise: number;
          created_at: string;
          cutting_charge_paise: number;
          cutting_option_id: string | null;
          id: string;
          product_id: string;
          quantity: number;
          reservation_id: string;
          reserved_g: number;
          unit_price_paise: number;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          cleaning_charge_paise?: number;
          created_at?: string;
          cutting_charge_paise?: number;
          cutting_option_id?: string | null;
          id?: string;
          product_id: string;
          quantity: number;
          reservation_id: string;
          reserved_g: number;
          unit_price_paise: number;
          variant_id: string;
        };
        Update: {
          cleaning_charge_paise?: number;
          created_at?: string;
          cutting_charge_paise?: number;
          cutting_option_id?: string | null;
          id?: string;
          product_id?: string;
          quantity?: number;
          reservation_id?: string;
          reserved_g?: number;
          unit_price_paise?: number;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checkout_reservation_items_cutting_option_allowed";
            columns: ["product_id", "cutting_option_id"];
            isOneToOne: false;
            referencedRelation: "product_cutting_options";
            referencedColumns: ["product_id", "cutting_option_id"];
          },
          {
            foreignKeyName: "checkout_reservation_items_cutting_option_id_fkey";
            columns: ["cutting_option_id"];
            isOneToOne: false;
            referencedRelation: "cutting_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservation_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservation_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
          {
            foreignKeyName: "checkout_reservation_items_reservation_id_fkey";
            columns: ["reservation_id"];
            isOneToOne: false;
            referencedRelation: "checkout_reservations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservation_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservation_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_availability";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      checkout_reservations: {
        Row: {
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_at: string;
          customer_profile_id: string | null;
          delivery_fee_paise: number;
          discount_paise: number;
          expires_at: string;
          id: string;
          idempotency_key: string;
          order_id: string | null;
          released_at: string | null;
          slot_id: string;
          status: Database["public"]["Enums"]["reservation_status"];
          subtotal_paise: number;
          total_paise: number;
          zone_id: string;
        };
        ComputedFields: never;
        Insert: {
          confirmed_at?: string | null;
          coupon_code?: string | null;
          coupon_id?: string | null;
          created_at?: string;
          customer_profile_id?: string | null;
          delivery_fee_paise?: number;
          discount_paise?: number;
          expires_at: string;
          id?: string;
          idempotency_key: string;
          order_id?: string | null;
          released_at?: string | null;
          slot_id: string;
          status?: Database["public"]["Enums"]["reservation_status"];
          subtotal_paise?: number;
          total_paise?: number;
          zone_id: string;
        };
        Update: {
          confirmed_at?: string | null;
          coupon_code?: string | null;
          coupon_id?: string | null;
          created_at?: string;
          customer_profile_id?: string | null;
          delivery_fee_paise?: number;
          discount_paise?: number;
          expires_at?: string;
          id?: string;
          idempotency_key?: string;
          order_id?: string | null;
          released_at?: string | null;
          slot_id?: string;
          status?: Database["public"]["Enums"]["reservation_status"];
          subtotal_paise?: number;
          total_paise?: number;
          zone_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "checkout_reservations_coupon_id_fkey";
            columns: ["coupon_id"];
            isOneToOne: false;
            referencedRelation: "coupons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservations_customer_profile_id_fkey";
            columns: ["customer_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservations_slot_id_fkey";
            columns: ["slot_id"];
            isOneToOne: false;
            referencedRelation: "delivery_slots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "checkout_reservations_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      cod_settlements: {
        Row: {
          collected_total_paise: number;
          created_at: string;
          expected_total_paise: number;
          id: string;
          notes: string | null;
          order_count: number;
          rider_profile_id: string;
          settled_at: string | null;
          settled_by: string | null;
          status: Database["public"]["Enums"]["cod_settlement_status"];
        };
        ComputedFields: never;
        Insert: {
          collected_total_paise?: number;
          created_at?: string;
          expected_total_paise?: number;
          id?: string;
          notes?: string | null;
          order_count?: number;
          rider_profile_id: string;
          settled_at?: string | null;
          settled_by?: string | null;
          status?: Database["public"]["Enums"]["cod_settlement_status"];
        };
        Update: {
          collected_total_paise?: number;
          created_at?: string;
          expected_total_paise?: number;
          id?: string;
          notes?: string | null;
          order_count?: number;
          rider_profile_id?: string;
          settled_at?: string | null;
          settled_by?: string | null;
          status?: Database["public"]["Enums"]["cod_settlement_status"];
        };
        Relationships: [
          {
            foreignKeyName: "cod_settlements_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "cod_settlements_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
          {
            foreignKeyName: "cod_settlements_settled_by_fkey";
            columns: ["settled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      collection_products: {
        Row: {
          collection_id: string;
          created_at: string;
          product_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          collection_id: string;
          created_at?: string;
          product_id: string;
          sort_order?: number;
        };
        Update: {
          collection_id?: string;
          created_at?: string;
          product_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "collection_products_collection_id_fkey";
            columns: ["collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_products_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_products_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      collections: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          slug: string;
          sort_order: number;
          subtitle: string | null;
          title_en: string;
          title_ta: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          slug: string;
          sort_order?: number;
          subtitle?: string | null;
          title_en: string;
          title_ta?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          slug?: string;
          sort_order?: number;
          subtitle?: string | null;
          title_en?: string;
          title_ta?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      combo_items: {
        Row: {
          combo_product_id: string;
          component_pack_weight_g: number;
          component_product_id: string;
          created_at: string;
          display_label: string | null;
          id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          combo_product_id: string;
          component_pack_weight_g: number;
          component_product_id: string;
          created_at?: string;
          display_label?: string | null;
          id?: string;
          sort_order?: number;
        };
        Update: {
          combo_product_id?: string;
          component_pack_weight_g?: number;
          component_product_id?: string;
          created_at?: string;
          display_label?: string | null;
          id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "combo_items_combo_product_id_fkey";
            columns: ["combo_product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "combo_items_combo_product_id_fkey";
            columns: ["combo_product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
          {
            foreignKeyName: "combo_items_component_product_id_fkey";
            columns: ["component_product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "combo_items_component_product_id_fkey";
            columns: ["component_product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      coupon_redemptions: {
        Row: {
          coupon_id: string;
          created_at: string;
          customer_profile_id: string | null;
          discount_paise: number;
          id: string;
          order_id: string;
        };
        ComputedFields: never;
        Insert: {
          coupon_id: string;
          created_at?: string;
          customer_profile_id?: string | null;
          discount_paise: number;
          id?: string;
          order_id: string;
        };
        Update: {
          coupon_id?: string;
          created_at?: string;
          customer_profile_id?: string | null;
          discount_paise?: number;
          id?: string;
          order_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey";
            columns: ["coupon_id"];
            isOneToOne: false;
            referencedRelation: "coupons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coupon_redemptions_customer_profile_id_fkey";
            columns: ["customer_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      coupons: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          discount_type: Database["public"]["Enums"]["coupon_discount_type"];
          id: string;
          is_active: boolean;
          max_discount_paise: number | null;
          min_order_paise: number;
          updated_at: string;
          usage_limit_per_customer: number;
          usage_limit_total: number | null;
          used_count: number;
          valid_from: string;
          valid_until: string | null;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          discount_type: Database["public"]["Enums"]["coupon_discount_type"];
          id?: string;
          is_active?: boolean;
          max_discount_paise?: number | null;
          min_order_paise?: number;
          updated_at?: string;
          usage_limit_per_customer?: number;
          usage_limit_total?: number | null;
          used_count?: number;
          valid_from?: string;
          valid_until?: string | null;
          value: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          discount_type?: Database["public"]["Enums"]["coupon_discount_type"];
          id?: string;
          is_active?: boolean;
          max_discount_paise?: number | null;
          min_order_paise?: number;
          updated_at?: string;
          usage_limit_per_customer?: number;
          usage_limit_total?: number | null;
          used_count?: number;
          valid_from?: string;
          valid_until?: string | null;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "coupons_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_addresses: {
        Row: {
          city: string;
          created_at: string;
          id: string;
          is_active: boolean;
          is_default: boolean;
          label: string;
          landmark: string | null;
          line1: string;
          line2: string | null;
          location: unknown;
          pincode: string;
          profile_id: string;
          recipient_name: string;
          recipient_phone: string;
          updated_at: string;
          zone_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          city?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_default?: boolean;
          label?: string;
          landmark?: string | null;
          line1: string;
          line2?: string | null;
          location?: unknown;
          pincode: string;
          profile_id: string;
          recipient_name: string;
          recipient_phone: string;
          updated_at?: string;
          zone_id?: string | null;
        };
        Update: {
          city?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_default?: boolean;
          label?: string;
          landmark?: string | null;
          line1?: string;
          line2?: string | null;
          location?: unknown;
          pincode?: string;
          profile_id?: string;
          recipient_name?: string;
          recipient_phone?: string;
          updated_at?: string;
          zone_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "customer_addresses_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_addresses_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      cutting_options: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          name_en: string;
          name_ta: string | null;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name_en: string;
          name_ta?: string | null;
          sort_order?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name_en?: string;
          name_ta?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      delivery_attempts: {
        Row: {
          cash_collected_paise: number | null;
          created_at: string;
          created_by: string | null;
          delivered_at_location: unknown;
          failure_reason: string | null;
          id: string;
          order_id: string;
          outcome: string;
          rider_profile_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          cash_collected_paise?: number | null;
          created_at?: string;
          created_by?: string | null;
          delivered_at_location?: unknown;
          failure_reason?: string | null;
          id?: string;
          order_id: string;
          outcome: string;
          rider_profile_id?: string | null;
        };
        Update: {
          cash_collected_paise?: number | null;
          created_at?: string;
          created_by?: string | null;
          delivered_at_location?: unknown;
          failure_reason?: string | null;
          id?: string;
          order_id?: string;
          outcome?: string;
          rider_profile_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_attempts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_attempts_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_attempts_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "delivery_attempts_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
        ];
      };
      delivery_personnel: {
        Row: {
          code: string;
          created_at: string;
          is_active: boolean;
          profile_id: string;
          slot_order_capacity: number;
          updated_at: string;
          vehicle_number: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          is_active?: boolean;
          profile_id: string;
          slot_order_capacity?: number;
          updated_at?: string;
          vehicle_number?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          is_active?: boolean;
          profile_id?: string;
          slot_order_capacity?: number;
          updated_at?: string;
          vehicle_number?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_personnel_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_slot_templates: {
        Row: {
          advance_booking_days: number;
          capacity_orders: number;
          created_at: string;
          cutoff_minutes_before_start: number;
          days_of_week: number[];
          end_time: string;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
          start_time: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          advance_booking_days?: number;
          capacity_orders?: number;
          created_at?: string;
          cutoff_minutes_before_start?: number;
          days_of_week: number[];
          end_time: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
          start_time: string;
          updated_at?: string;
        };
        Update: {
          advance_booking_days?: number;
          capacity_orders?: number;
          created_at?: string;
          cutoff_minutes_before_start?: number;
          days_of_week?: number[];
          end_time?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          sort_order?: number;
          start_time?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      delivery_slots: {
        Row: {
          block_reason: string | null;
          booked_count: number;
          capacity_orders: number;
          created_at: string;
          cutoff_minutes_before_start: number;
          end_time: string;
          id: string;
          is_blocked: boolean;
          reserved_count: number;
          slot_date: string;
          start_time: string;
          template_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          block_reason?: string | null;
          booked_count?: number;
          capacity_orders: number;
          created_at?: string;
          cutoff_minutes_before_start?: number;
          end_time: string;
          id?: string;
          is_blocked?: boolean;
          reserved_count?: number;
          slot_date: string;
          start_time: string;
          template_id?: string | null;
          updated_at?: string;
        };
        Update: {
          block_reason?: string | null;
          booked_count?: number;
          capacity_orders?: number;
          created_at?: string;
          cutoff_minutes_before_start?: number;
          end_time?: string;
          id?: string;
          is_blocked?: boolean;
          reserved_count?: number;
          slot_date?: string;
          start_time?: string;
          template_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_slots_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "delivery_slot_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_zones: {
        Row: {
          boundary: unknown;
          center: unknown;
          created_at: string;
          delivery_fee_paise: number;
          description: string | null;
          id: string;
          is_active: boolean;
          max_orders_per_slot: number | null;
          min_order_paise: number;
          name: string;
          radius_m: number | null;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          boundary?: unknown;
          center?: unknown;
          created_at?: string;
          delivery_fee_paise?: number;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          max_orders_per_slot?: number | null;
          min_order_paise?: number;
          name: string;
          radius_m?: number | null;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          boundary?: unknown;
          center?: unknown;
          created_at?: string;
          delivery_fee_paise?: number;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          max_orders_per_slot?: number | null;
          min_order_paise?: number;
          name?: string;
          radius_m?: number | null;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      inventory_batches: {
        Row: {
          business_date: string;
          consumed_qty_g: number;
          id: string;
          notes: string | null;
          procurement_cost_paise_per_kg: number | null;
          product_id: string;
          received_at: string;
          received_by: string | null;
          received_qty_g: number;
          remaining_g: number | null;
          seq: number;
          source_contact: string | null;
          source_name: string | null;
          wasted_qty_g: number;
        };
        ComputedFields: never;
        Insert: {
          business_date?: string;
          consumed_qty_g?: number;
          id?: string;
          notes?: string | null;
          procurement_cost_paise_per_kg?: number | null;
          product_id: string;
          received_at?: string;
          received_by?: string | null;
          received_qty_g: number;
          remaining_g?: never;
          seq?: never;
          source_contact?: string | null;
          source_name?: string | null;
          wasted_qty_g?: number;
        };
        Update: {
          business_date?: string;
          consumed_qty_g?: number;
          id?: string;
          notes?: string | null;
          procurement_cost_paise_per_kg?: number | null;
          product_id?: string;
          received_at?: string;
          received_by?: string | null;
          received_qty_g?: number;
          remaining_g?: never;
          seq?: never;
          source_contact?: string | null;
          source_name?: string | null;
          wasted_qty_g?: number;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_batches_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
          {
            foreignKeyName: "inventory_batches_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      order_delivery_pins: {
        Row: {
          attempt_count: number;
          confirmed_at: string | null;
          expires_at: string;
          issued_at: string;
          locked_until: string | null;
          order_id: string;
          pin_hash: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_count?: number;
          confirmed_at?: string | null;
          expires_at: string;
          issued_at?: string;
          locked_until?: string | null;
          order_id: string;
          pin_hash: string;
        };
        Update: {
          attempt_count?: number;
          confirmed_at?: string | null;
          expires_at?: string;
          issued_at?: string;
          locked_until?: string | null;
          order_id?: string;
          pin_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_delivery_pins_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_events: {
        Row: {
          actor_profile_id: string | null;
          created_at: string;
          event_type: string;
          from_status: Database["public"]["Enums"]["order_status"] | null;
          id: number;
          metadata: NonNullable<Json>;
          order_id: string;
          to_status: Database["public"]["Enums"]["order_status"] | null;
        };
        ComputedFields: never;
        Insert: {
          actor_profile_id?: string | null;
          created_at?: string;
          event_type: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          id?: number;
          metadata?: NonNullable<Json>;
          order_id: string;
          to_status?: Database["public"]["Enums"]["order_status"] | null;
        };
        Update: {
          actor_profile_id?: string | null;
          created_at?: string;
          event_type?: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          id?: number;
          metadata?: NonNullable<Json>;
          order_id?: string;
          to_status?: Database["public"]["Enums"]["order_status"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "order_events_actor_profile_id_fkey";
            columns: ["actor_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          cleaning_charge_paise: number;
          consumed_g: number;
          created_at: string;
          cutting_charge_paise: number;
          cutting_name: string | null;
          cutting_option_id: string | null;
          id: string;
          line_total_paise: number;
          order_id: string;
          pack_weight_g: number;
          product_id: string;
          product_name_en: string;
          product_name_ta: string | null;
          quantity: number;
          unit_price_paise: number;
          variant_id: string;
          variant_label: string;
        };
        ComputedFields: never;
        Insert: {
          cleaning_charge_paise?: number;
          consumed_g: number;
          created_at?: string;
          cutting_charge_paise?: number;
          cutting_name?: string | null;
          cutting_option_id?: string | null;
          id?: string;
          line_total_paise: number;
          order_id: string;
          pack_weight_g: number;
          product_id: string;
          product_name_en: string;
          product_name_ta?: string | null;
          quantity: number;
          unit_price_paise: number;
          variant_id: string;
          variant_label: string;
        };
        Update: {
          cleaning_charge_paise?: number;
          consumed_g?: number;
          created_at?: string;
          cutting_charge_paise?: number;
          cutting_name?: string | null;
          cutting_option_id?: string | null;
          id?: string;
          line_total_paise?: number;
          order_id?: string;
          pack_weight_g?: number;
          product_id?: string;
          product_name_en?: string;
          product_name_ta?: string | null;
          quantity?: number;
          unit_price_paise?: number;
          variant_id?: string;
          variant_label?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_cutting_option_allowed";
            columns: ["product_id", "cutting_option_id"];
            isOneToOne: false;
            referencedRelation: "product_cutting_options";
            referencedColumns: ["product_id", "cutting_option_id"];
          },
          {
            foreignKeyName: "order_items_cutting_option_id_fkey";
            columns: ["cutting_option_id"];
            isOneToOne: false;
            referencedRelation: "cutting_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "product_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "v_variant_availability";
            referencedColumns: ["variant_id"];
          },
        ];
      };
      order_rider_assignments: {
        Row: {
          assigned_by: string | null;
          created_at: string;
          distance_m: number | null;
          end_reason: string | null;
          ended_at: string | null;
          id: string;
          order_id: string;
          rider_profile_id: string;
          sequence_no: number | null;
          status: Database["public"]["Enums"]["rider_assignment_status"];
        };
        ComputedFields: never;
        Insert: {
          assigned_by?: string | null;
          created_at?: string;
          distance_m?: number | null;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          order_id: string;
          rider_profile_id: string;
          sequence_no?: number | null;
          status?: Database["public"]["Enums"]["rider_assignment_status"];
        };
        Update: {
          assigned_by?: string | null;
          created_at?: string;
          distance_m?: number | null;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          order_id?: string;
          rider_profile_id?: string;
          sequence_no?: number | null;
          status?: Database["public"]["Enums"]["rider_assignment_status"];
        };
        Relationships: [
          {
            foreignKeyName: "order_rider_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_rider_assignments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_rider_assignments_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "order_rider_assignments_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
        ];
      };
      orders: {
        Row: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        ComputedFields: never;
        Insert: {
          address_line1?: string | null;
          address_line2?: string | null;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          city?: string | null;
          cod_collected_paise?: number | null;
          cod_settlement_id?: string | null;
          confirmed_at?: string | null;
          coupon_code?: string | null;
          coupon_id?: string | null;
          created_by?: string | null;
          customer_note?: string | null;
          customer_profile_id?: string | null;
          delivered_at?: string | null;
          delivery_fee_paise?: number;
          delivery_location?: unknown;
          delivery_sequence?: number | null;
          discount_paise?: number;
          dispatched_at?: string | null;
          id?: string;
          internal_note?: string | null;
          landmark?: string | null;
          order_number?: string;
          packing_checklist?: NonNullable<Json>;
          payment_status?: Database["public"]["Enums"]["payment_status"];
          pincode?: string | null;
          placed_at?: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at?: string | null;
          rider_profile_id?: string | null;
          slot_date?: string | null;
          slot_end_time?: string | null;
          slot_id?: string | null;
          slot_start_time?: string | null;
          source?: Database["public"]["Enums"]["order_source"];
          status?: Database["public"]["Enums"]["order_status"];
          subtotal_paise?: number;
          total_paise?: number;
          updated_at?: string;
          zone_id?: string | null;
          zone_name?: string | null;
        };
        Update: {
          address_line1?: string | null;
          address_line2?: string | null;
          cancellation_reason?: string | null;
          cancelled_at?: string | null;
          city?: string | null;
          cod_collected_paise?: number | null;
          cod_settlement_id?: string | null;
          confirmed_at?: string | null;
          coupon_code?: string | null;
          coupon_id?: string | null;
          created_by?: string | null;
          customer_note?: string | null;
          customer_profile_id?: string | null;
          delivered_at?: string | null;
          delivery_fee_paise?: number;
          delivery_location?: unknown;
          delivery_sequence?: number | null;
          discount_paise?: number;
          dispatched_at?: string | null;
          id?: string;
          internal_note?: string | null;
          landmark?: string | null;
          order_number?: string;
          packing_checklist?: NonNullable<Json>;
          payment_status?: Database["public"]["Enums"]["payment_status"];
          pincode?: string | null;
          placed_at?: string;
          recipient_name?: string;
          recipient_phone?: string;
          rider_assigned_at?: string | null;
          rider_profile_id?: string | null;
          slot_date?: string | null;
          slot_end_time?: string | null;
          slot_id?: string | null;
          slot_start_time?: string | null;
          source?: Database["public"]["Enums"]["order_source"];
          status?: Database["public"]["Enums"]["order_status"];
          subtotal_paise?: number;
          total_paise?: number;
          updated_at?: string;
          zone_id?: string | null;
          zone_name?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "orders_cod_settlement_id_fkey";
            columns: ["cod_settlement_id"];
            isOneToOne: false;
            referencedRelation: "cod_settlements";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_coupon_id_fkey";
            columns: ["coupon_id"];
            isOneToOne: false;
            referencedRelation: "coupons";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_customer_profile_id_fkey";
            columns: ["customer_profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "orders_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
          {
            foreignKeyName: "orders_slot_id_fkey";
            columns: ["slot_id"];
            isOneToOne: false;
            referencedRelation: "delivery_slots";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "delivery_zones";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_paise: number;
          created_at: string;
          failure_reason: string | null;
          id: string;
          idempotency_key: string | null;
          method: string | null;
          order_id: string;
          provider: string;
          provider_order_id: string | null;
          provider_payment_id: string | null;
          raw: Json | null;
          state: Database["public"]["Enums"]["payment_state"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paise: number;
          created_at?: string;
          failure_reason?: string | null;
          id?: string;
          idempotency_key?: string | null;
          method?: string | null;
          order_id: string;
          provider?: string;
          provider_order_id?: string | null;
          provider_payment_id?: string | null;
          raw?: Json | null;
          state?: Database["public"]["Enums"]["payment_state"];
          updated_at?: string;
        };
        Update: {
          amount_paise?: number;
          created_at?: string;
          failure_reason?: string | null;
          id?: string;
          idempotency_key?: string | null;
          method?: string | null;
          order_id?: string;
          provider?: string;
          provider_order_id?: string | null;
          provider_payment_id?: string | null;
          raw?: Json | null;
          state?: Database["public"]["Enums"]["payment_state"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      product_cutting_options: {
        Row: {
          created_at: string;
          cutting_option_id: string;
          extra_charge_paise: number;
          is_default: boolean;
          product_id: string;
          yield_pct: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          cutting_option_id: string;
          extra_charge_paise?: number;
          is_default?: boolean;
          product_id: string;
          yield_pct?: number | null;
        };
        Update: {
          created_at?: string;
          cutting_option_id?: string;
          extra_charge_paise?: number;
          is_default?: boolean;
          product_id?: string;
          yield_pct?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_cutting_options_cutting_option_id_fkey";
            columns: ["cutting_option_id"];
            isOneToOne: false;
            referencedRelation: "cutting_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_cutting_options_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_cutting_options_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      product_images: {
        Row: {
          alt_text: string | null;
          byte_size: number | null;
          created_at: string;
          height: number | null;
          id: string;
          is_primary: boolean;
          product_id: string;
          sort_order: number;
          storage_path: string;
          width: number | null;
        };
        ComputedFields: never;
        Insert: {
          alt_text?: string | null;
          byte_size?: number | null;
          created_at?: string;
          height?: number | null;
          id?: string;
          is_primary?: boolean;
          product_id: string;
          sort_order?: number;
          storage_path: string;
          width?: number | null;
        };
        Update: {
          alt_text?: string | null;
          byte_size?: number | null;
          created_at?: string;
          height?: number | null;
          id?: string;
          is_primary?: boolean;
          product_id?: string;
          sort_order?: number;
          storage_path?: string;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_images_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      product_stock: {
        Row: {
          available_g: number;
          product_id: string;
          reserved_g: number;
          sold_g: number;
          updated_at: string;
          wasted_g: number;
        };
        ComputedFields: never;
        Insert: {
          available_g?: number;
          product_id: string;
          reserved_g?: number;
          sold_g?: number;
          updated_at?: string;
          wasted_g?: number;
        };
        Update: {
          available_g?: number;
          product_id?: string;
          reserved_g?: number;
          sold_g?: number;
          updated_at?: string;
          wasted_g?: number;
        };
        Relationships: [
          {
            foreignKeyName: "product_stock_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: true;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_stock_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: true;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      product_variants: {
        Row: {
          cleaning_charge_paise: number;
          created_at: string;
          estimated_net_weight_max_g: number | null;
          estimated_net_weight_min_g: number | null;
          id: string;
          is_active: boolean;
          label: string;
          pack_weight_g: number;
          price_paise: number;
          product_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cleaning_charge_paise?: number;
          created_at?: string;
          estimated_net_weight_max_g?: number | null;
          estimated_net_weight_min_g?: number | null;
          id?: string;
          is_active?: boolean;
          label: string;
          pack_weight_g: number;
          price_paise: number;
          product_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          cleaning_charge_paise?: number;
          created_at?: string;
          estimated_net_weight_max_g?: number | null;
          estimated_net_weight_min_g?: number | null;
          id?: string;
          is_active?: boolean;
          label?: string;
          pack_weight_g?: number;
          price_paise?: number;
          product_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      products: {
        Row: {
          category_id: string;
          created_at: string;
          description_en: string | null;
          description_ta: string | null;
          gross_weight_g: number | null;
          id: string;
          is_active: boolean;
          is_available: boolean;
          is_combo: boolean;
          low_stock_threshold_g: number;
          meta_description: string | null;
          meta_title: string | null;
          name_en: string;
          name_ta: string | null;
          net_weight_max_g: number | null;
          net_weight_min_g: number | null;
          slug: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          created_at?: string;
          description_en?: string | null;
          description_ta?: string | null;
          gross_weight_g?: number | null;
          id?: string;
          is_active?: boolean;
          is_available?: boolean;
          is_combo?: boolean;
          low_stock_threshold_g?: number;
          meta_description?: string | null;
          meta_title?: string | null;
          name_en: string;
          name_ta?: string | null;
          net_weight_max_g?: number | null;
          net_weight_min_g?: number | null;
          slug: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          description_en?: string | null;
          description_ta?: string | null;
          gross_weight_g?: number | null;
          id?: string;
          is_active?: boolean;
          is_available?: boolean;
          is_combo?: boolean;
          low_stock_threshold_g?: number;
          meta_description?: string | null;
          meta_title?: string | null;
          name_en?: string;
          name_ta?: string | null;
          net_weight_max_g?: number | null;
          net_weight_min_g?: number | null;
          slug?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          deactivated_at: string | null;
          full_name: string | null;
          id: string;
          is_active: boolean;
          phone: string | null;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deactivated_at?: string | null;
          full_name?: string | null;
          id: string;
          is_active?: boolean;
          phone?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          deactivated_at?: string | null;
          full_name?: string | null;
          id?: string;
          is_active?: boolean;
          phone?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          created_at: string;
          id: string;
          platform: string | null;
          profile_id: string;
          token: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          platform?: string | null;
          profile_id?: string;
          token: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          platform?: string | null;
          profile_id?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      refunds: {
        Row: {
          amount_paise: number;
          created_at: string;
          created_by: string | null;
          id: string;
          idempotency_key: string | null;
          order_id: string;
          payment_id: string;
          provider_refund_id: string | null;
          reason: string | null;
          status: Database["public"]["Enums"]["refund_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_paise: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          idempotency_key?: string | null;
          order_id: string;
          payment_id: string;
          provider_refund_id?: string | null;
          reason?: string | null;
          status?: Database["public"]["Enums"]["refund_status"];
          updated_at?: string;
        };
        Update: {
          amount_paise?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          idempotency_key?: string | null;
          order_id?: string;
          payment_id?: string;
          provider_refund_id?: string | null;
          reason?: string | null;
          status?: Database["public"]["Enums"]["refund_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "refunds_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      rider_availability: {
        Row: {
          available_date: string;
          created_at: string;
          id: string;
          is_available: boolean;
          note: string | null;
          rider_profile_id: string;
          slot_order_capacity: number | null;
        };
        ComputedFields: never;
        Insert: {
          available_date: string;
          created_at?: string;
          id?: string;
          is_available?: boolean;
          note?: string | null;
          rider_profile_id: string;
          slot_order_capacity?: number | null;
        };
        Update: {
          available_date?: string;
          created_at?: string;
          id?: string;
          is_available?: boolean;
          note?: string | null;
          rider_profile_id?: string;
          slot_order_capacity?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "rider_availability_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "rider_availability_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: false;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
        ];
      };
      rider_locations: {
        Row: {
          accuracy_m: number | null;
          active_order_id: string | null;
          heading: number | null;
          location: unknown;
          recorded_at: string;
          rider_profile_id: string;
          speed_mps: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          active_order_id?: string | null;
          heading?: number | null;
          location: unknown;
          recorded_at: string;
          rider_profile_id: string;
          speed_mps?: number | null;
          updated_at?: string;
        };
        Update: {
          accuracy_m?: number | null;
          active_order_id?: string | null;
          heading?: number | null;
          location?: unknown;
          recorded_at?: string;
          rider_profile_id?: string;
          speed_mps?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rider_locations_active_order_id_fkey";
            columns: ["active_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rider_locations_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: true;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "rider_locations_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: true;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          batch_id: string | null;
          created_at: string;
          created_by: string | null;
          id: number;
          movement_type: Database["public"]["Enums"]["stock_movement_type"];
          note: string | null;
          product_id: string;
          qty_g: number;
          reference_id: string | null;
          reference_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          batch_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: number;
          movement_type: Database["public"]["Enums"]["stock_movement_type"];
          note?: string | null;
          product_id: string;
          qty_g: number;
          reference_id?: string | null;
          reference_type?: string | null;
        };
        Update: {
          batch_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: number;
          movement_type?: Database["public"]["Enums"]["stock_movement_type"];
          note?: string | null;
          product_id?: string;
          qty_g?: number;
          reference_id?: string | null;
          reference_type?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "inventory_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
        ];
      };
      store_closures: {
        Row: {
          closure_date: string;
          created_at: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          closure_date: string;
          created_at?: string;
          reason?: string | null;
        };
        Update: {
          closure_date?: string;
          created_at?: string;
          reason?: string | null;
        };
        Relationships: [];
      };
      store_hours: {
        Row: {
          close_time: string | null;
          day_of_week: number;
          is_closed: boolean;
          open_time: string | null;
        };
        ComputedFields: never;
        Insert: {
          close_time?: string | null;
          day_of_week: number;
          is_closed?: boolean;
          open_time?: string | null;
        };
        Update: {
          close_time?: string | null;
          day_of_week?: number;
          is_closed?: boolean;
          open_time?: string | null;
        };
        Relationships: [];
      };
      store_profile: {
        Row: {
          address_line: string | null;
          city: string;
          contact_phone: string | null;
          id: boolean;
          location: unknown;
          name: string;
          pincode: string | null;
          prep_capacity_per_slot: number;
          prep_lead_minutes: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_line?: string | null;
          city?: string;
          contact_phone?: string | null;
          id?: boolean;
          location?: unknown;
          name?: string;
          pincode?: string | null;
          prep_capacity_per_slot?: number;
          prep_lead_minutes?: number;
          updated_at?: string;
        };
        Update: {
          address_line?: string | null;
          city?: string;
          contact_phone?: string | null;
          id?: boolean;
          location?: unknown;
          name?: string;
          pincode?: string | null;
          prep_capacity_per_slot?: number;
          prep_lead_minutes?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      v_admin_product_performance: {
        Row: {
          category_name: string | null;
          cogs_paise: number | null;
          gross_profit_paise: number | null;
          is_combo: boolean;
          name_en: string;
          product_id: string;
          qty_sold: number | null;
          revenue_paise: number | null;
          wastage_cost_paise: number | null;
          wasted_g: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_admin_revenue_daily: {
        Row: {
          business_date: string | null;
          delivery_fee_paise: number | null;
          discount_paise: number | null;
          order_count: number | null;
          revenue_paise: number | null;
          subtotal_paise: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_admin_summary: {
        Row: {
          gross_profit_paise: number | null;
          order_count: number | null;
          revenue_paise: number | null;
          wastage_cost_paise: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      v_rider_cash_balance: {
        Row: {
          pending_collection_paise: number | null;
          rider_code: string;
          rider_profile_id: string;
          uncollected_cash_paise: number | null;
          unsettled_order_count: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "delivery_personnel_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      v_rider_location_points: {
        Row: {
          accuracy_m: number | null;
          active_order_id: string | null;
          heading: number | null;
          lat: number | null;
          lng: number | null;
          recorded_at: string;
          rider_profile_id: string;
          speed_mps: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accuracy_m?: number | null;
          active_order_id?: string | null;
          heading?: number | null;
          lat?: never;
          lng?: never;
          recorded_at?: string | null;
          rider_profile_id?: string | null;
          speed_mps?: number | null;
          updated_at?: string | null;
        };
        Update: {
          accuracy_m?: number | null;
          active_order_id?: string | null;
          heading?: number | null;
          lat?: never;
          lng?: never;
          recorded_at?: string | null;
          rider_profile_id?: string | null;
          speed_mps?: number | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rider_locations_active_order_id_fkey";
            columns: ["active_order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rider_locations_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: true;
            referencedRelation: "delivery_personnel";
            referencedColumns: ["profile_id"];
          },
          {
            foreignKeyName: "rider_locations_rider_profile_id_fkey";
            columns: ["rider_profile_id"];
            isOneToOne: true;
            referencedRelation: "v_rider_cash_balance";
            referencedColumns: ["rider_profile_id"];
          },
        ];
      };
      v_variant_availability: {
        Row: {
          available_g: number;
          category_id: string;
          cleaning_charge_paise: number;
          is_sellable: boolean | null;
          label: string;
          name_en: string;
          name_ta: string | null;
          pack_weight_g: number;
          packs_available: number | null;
          price_paise: number;
          product_id: string;
          reserved_g: number;
          slug: string;
          variant_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "product_variants_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "v_admin_product_performance";
            referencedColumns: ["product_id"];
          },
          {
            foreignKeyName: "products_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      adjust_stock: {
        Args: { p_delta_g: number; p_product_id: string; p_reason: string };
        Returns: {
          available_g: number;
          product_id: string;
          reserved_g: number;
          sold_g: number;
          updated_at: string;
          wasted_g: number;
        };
        SetofOptions: {
          from: "*";
          to: "product_stock";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_assign_rider: {
        Args: { p_order_id: string; p_rider_profile_id: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_confirm_cod_settlement: {
        Args: { p_notes?: string; p_settlement_id: string };
        Returns: {
          collected_total_paise: number;
          created_at: string;
          expected_total_paise: number;
          id: string;
          notes: string | null;
          order_count: number;
          rider_profile_id: string;
          settled_at: string | null;
          settled_by: string | null;
          status: Database["public"]["Enums"]["cod_settlement_status"];
        };
        SetofOptions: {
          from: "*";
          to: "cod_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_create_cod_settlement: {
        Args: { p_rider_profile_id: string };
        Returns: {
          collected_total_paise: number;
          created_at: string;
          expected_total_paise: number;
          id: string;
          notes: string | null;
          order_count: number;
          rider_profile_id: string;
          settled_at: string | null;
          settled_by: string | null;
          status: Database["public"]["Enums"]["cod_settlement_status"];
        };
        SetofOptions: {
          from: "*";
          to: "cod_settlements";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_delete_push_tokens: { Args: { p_tokens: string[] }; Returns: undefined };
      admin_force_confirm_delivery: {
        Args: { p_cash_collected_paise?: number; p_order_id: string; p_reason: string };
        Returns: Json;
      };
      admin_list_push_tokens: { Args: { p_profile_id: string }; Returns: string[] };
      admin_product_performance: {
        Args: Record<PropertyKey, never>;
        Returns: {
          category_name: string | null;
          cogs_paise: number | null;
          gross_profit_paise: number | null;
          is_combo: boolean;
          name_en: string;
          product_id: string;
          qty_sold: number | null;
          revenue_paise: number | null;
          wastage_cost_paise: number | null;
          wasted_g: number | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "v_admin_product_performance";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_reschedule_order: {
        Args: { p_new_slot_id: string; p_order_id: string; p_reason: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_return_undeliverable: {
        Args: { p_order_id: string; p_reason: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_revenue_daily: {
        Args: Record<PropertyKey, never>;
        Returns: {
          business_date: string | null;
          delivery_fee_paise: number | null;
          discount_paise: number | null;
          order_count: number | null;
          revenue_paise: number | null;
          subtotal_paise: number | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "v_admin_revenue_daily";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_set_role: {
        Args: { p_profile_id: string; p_role: Database["public"]["Enums"]["app_role"] };
        Returns: {
          created_at: string;
          deactivated_at: string | null;
          full_name: string | null;
          id: string;
          is_active: boolean;
          phone: string | null;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          gross_profit_paise: number | null;
          order_count: number | null;
          revenue_paise: number | null;
          wastage_cost_paise: number | null;
        }[];
        SetofOptions: {
          from: "*";
          to: "v_admin_summary";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      admin_update_order_status: {
        Args: { p_order_id: string; p_status: Database["public"]["Enums"]["order_status"] };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_update_packing_checklist: {
        Args: { p_checklist: Json; p_order_id: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_update_store_profile: {
        Args: {
          p_address_line?: string;
          p_city?: string;
          p_contact_phone?: string;
          p_latitude?: number;
          p_longitude?: number;
          p_name: string;
          p_pincode?: string;
          p_prep_capacity_per_slot: number;
          p_prep_lead_minutes: number;
        };
        Returns: {
          address_line: string | null;
          city: string;
          contact_phone: string | null;
          id: boolean;
          location: unknown;
          name: string;
          pincode: string | null;
          prep_capacity_per_slot: number;
          prep_lead_minutes: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "store_profile";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_upsert_delivery_zone: {
        Args: {
          p_boundary_geojson?: string;
          p_center_lat?: number;
          p_center_lng?: number;
          p_delivery_fee_paise: number;
          p_description?: string;
          p_id?: string;
          p_is_active?: boolean;
          p_max_orders_per_slot?: number;
          p_min_order_paise: number;
          p_name: string;
          p_radius_m?: number;
          p_sort_order?: number;
        };
        Returns: {
          boundary: unknown;
          center: unknown;
          created_at: string;
          delivery_fee_paise: number;
          description: string | null;
          id: string;
          is_active: boolean;
          max_orders_per_slot: number | null;
          min_order_paise: number;
          name: string;
          radius_m: number | null;
          sort_order: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "delivery_zones";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      admin_upsert_rider: {
        Args: {
          p_code: string;
          p_is_active?: boolean;
          p_profile_id: string;
          p_slot_order_capacity?: number;
          p_vehicle_number?: string;
        };
        Returns: {
          code: string;
          created_at: string;
          is_active: boolean;
          profile_id: string;
          slot_order_capacity: number;
          updated_at: string;
          vehicle_number: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "delivery_personnel";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      available_delivery_slots: {
        Args: { p_days?: number; p_zone_id?: string };
        Returns: {
          capacity: number;
          committed: number;
          end_time: string;
          is_bookable: boolean;
          remaining: number;
          slot_date: string;
          slot_id: string;
          start_time: string;
          unavailable_reason: string;
        }[];
      };
      business_instant: { Args: { p_date: string; p_time: string }; Returns: string };
      business_now: { Args: Record<PropertyKey, never>; Returns: string };
      business_today: { Args: Record<PropertyKey, never>; Returns: string };
      cancel_order: {
        Args: { p_order_id: string; p_reason?: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      confirm_reservation: {
        Args: {
          p_address_line1?: string;
          p_address_line2?: string;
          p_city?: string;
          p_customer_note?: string;
          p_landmark?: string;
          p_lat?: number;
          p_lng?: number;
          p_mark_paid?: boolean;
          p_payment_provider?: string;
          p_payment_reference?: string;
          p_pincode?: string;
          p_recipient_name: string;
          p_recipient_phone: string;
          p_reservation_id: string;
          p_source?: Database["public"]["Enums"]["order_source"];
        };
        Returns: Json;
      };
      consume_inventory_fifo: {
        Args: {
          p_actor: string;
          p_as_wastage: boolean;
          p_movement: Database["public"]["Enums"]["stock_movement_type"];
          p_note: string;
          p_product_id: string;
          p_qty_g: number;
          p_reference_id: string;
          p_reference_type: string;
        };
        Returns: undefined;
      };
      current_app_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["app_role"];
      };
      custom_access_token_hook: { Args: { event: Json }; Returns: Json };
      effective_slot_capacity: { Args: { p_slot_id: string }; Returns: number };
      ensure_slots_for_range: { Args: { p_from: string; p_to: string }; Returns: number };
      expire_stale_reservations: { Args: { p_limit?: number }; Returns: number };
      get_free_delivery_threshold: { Args: Record<PropertyKey, never>; Returns: number };
      get_frequently_bought_with: {
        Args: { p_limit?: number; p_product_id: string };
        Returns: {
          co_purchase_count: number;
          product_id: string;
        }[];
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_delivery: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_privileged_connection: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_store_open_on: { Args: { p_date: string }; Returns: boolean };
      issue_delivery_pin: { Args: { p_order_id: string }; Returns: string };
      log_audit_event: {
        Args: {
          p_action: string;
          p_after?: Json;
          p_before?: Json;
          p_entity_id: string;
          p_entity_type: string;
        };
        Returns: undefined;
      };
      ping_rider_location: {
        Args: {
          p_accuracy_m?: number;
          p_heading?: number;
          p_lat: number;
          p_lng: number;
          p_order_id?: string;
          p_speed_mps?: number;
        };
        Returns: undefined;
      };
      publish_daily_catch: {
        Args: { p_available?: boolean; p_product_ids: string[] };
        Returns: {
          category_id: string;
          created_at: string;
          description_en: string | null;
          description_ta: string | null;
          gross_weight_g: number | null;
          id: string;
          is_active: boolean;
          is_available: boolean;
          is_combo: boolean;
          low_stock_threshold_g: number;
          meta_description: string | null;
          meta_title: string | null;
          name_en: string;
          name_ta: string | null;
          net_weight_max_g: number | null;
          net_weight_min_g: number | null;
          slug: string;
          sort_order: number;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "products";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      receive_inventory: {
        Args: {
          p_business_date?: string;
          p_notes?: string;
          p_procurement_cost_paise_per_kg?: number;
          p_product_id: string;
          p_received_qty_g: number;
          p_source_contact?: string;
          p_source_name?: string;
        };
        Returns: {
          business_date: string;
          consumed_qty_g: number;
          id: string;
          notes: string | null;
          procurement_cost_paise_per_kg: number | null;
          product_id: string;
          received_at: string;
          received_by: string | null;
          received_qty_g: number;
          remaining_g: number | null;
          seq: number;
          source_contact: string | null;
          source_name: string | null;
          wasted_qty_g: number;
        };
        SetofOptions: {
          from: "*";
          to: "inventory_batches";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_offline_sale: {
        Args: { p_note?: string; p_product_id: string; p_qty_g: number };
        Returns: {
          available_g: number;
          product_id: string;
          reserved_g: number;
          sold_g: number;
          updated_at: string;
          wasted_g: number;
        };
        SetofOptions: {
          from: "*";
          to: "product_stock";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_wastage: {
        Args: { p_product_id: string; p_qty_g: number; p_reason: string };
        Returns: {
          available_g: number;
          product_id: string;
          reserved_g: number;
          sold_g: number;
          updated_at: string;
          wasted_g: number;
        };
        SetofOptions: {
          from: "*";
          to: "product_stock";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      release_reservation: { Args: { p_reservation_id: string }; Returns: boolean };
      release_reservation_internal: {
        Args: {
          p_reservation_id: string;
          p_status: Database["public"]["Enums"]["reservation_status"];
        };
        Returns: boolean;
      };
      reserve_checkout: {
        Args: {
          p_coupon_code?: string;
          p_idempotency_key: string;
          p_items: Json;
          p_slot_id: string;
          p_ttl_seconds?: number;
          p_zone_id: string;
        };
        Returns: Json;
      };
      resolve_delivery_zone: {
        Args: { p_lat: number; p_lng: number };
        Returns: {
          boundary: unknown;
          center: unknown;
          created_at: string;
          delivery_fee_paise: number;
          description: string | null;
          id: string;
          is_active: boolean;
          max_orders_per_slot: number | null;
          min_order_paise: number;
          name: string;
          radius_m: number | null;
          sort_order: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "delivery_zones";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rider_capacity_for_date: { Args: { p_date: string }; Returns: number };
      rider_confirm_delivery: {
        Args: { p_cash_collected_paise?: number; p_order_id: string; p_pin: string };
        Returns: Json;
      };
      rider_report_failed_delivery: {
        Args: { p_order_id: string; p_reason: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rider_set_availability: {
        Args: { p_date: string; p_is_available: boolean; p_slot_order_capacity?: number };
        Returns: {
          available_date: string;
          created_at: string;
          id: string;
          is_available: boolean;
          note: string | null;
          rider_profile_id: string;
          slot_order_capacity: number | null;
        };
        SetofOptions: {
          from: "*";
          to: "rider_availability";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      rider_start_delivery: {
        Args: { p_order_id: string };
        Returns: {
          address_line1: string | null;
          address_line2: string | null;
          cancellation_reason: string | null;
          cancelled_at: string | null;
          city: string | null;
          cod_collected_paise: number | null;
          cod_settlement_id: string | null;
          confirmed_at: string | null;
          coupon_code: string | null;
          coupon_id: string | null;
          created_by: string | null;
          customer_note: string | null;
          customer_profile_id: string | null;
          delivered_at: string | null;
          delivery_fee_paise: number;
          delivery_location: unknown;
          delivery_sequence: number | null;
          discount_paise: number;
          dispatched_at: string | null;
          id: string;
          internal_note: string | null;
          landmark: string | null;
          order_number: string;
          packing_checklist: NonNullable<Json>;
          payment_status: Database["public"]["Enums"]["payment_status"];
          pincode: string | null;
          placed_at: string;
          recipient_name: string;
          recipient_phone: string;
          rider_assigned_at: string | null;
          rider_profile_id: string | null;
          slot_date: string | null;
          slot_end_time: string | null;
          slot_id: string | null;
          slot_start_time: string | null;
          source: Database["public"]["Enums"]["order_source"];
          status: Database["public"]["Enums"]["order_status"];
          subtotal_paise: number;
          total_paise: number;
          updated_at: string;
          zone_id: string | null;
          zone_name: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_customer_address: {
        Args: {
          p_city: string;
          p_id?: string;
          p_is_default?: boolean;
          p_label?: string;
          p_landmark?: string;
          p_lat: number;
          p_line1: string;
          p_line2?: string;
          p_lng: number;
          p_pincode: string;
          p_recipient_name: string;
          p_recipient_phone: string;
        };
        Returns: {
          city: string;
          created_at: string;
          id: string;
          is_active: boolean;
          is_default: boolean;
          label: string;
          landmark: string | null;
          line1: string;
          line2: string | null;
          location: unknown;
          pincode: string;
          profile_id: string;
          recipient_name: string;
          recipient_phone: string;
          updated_at: string;
          zone_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "customer_addresses";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_slot_blocked: {
        Args: { p_blocked: boolean; p_reason?: string; p_slot_id: string };
        Returns: {
          block_reason: string | null;
          booked_count: number;
          capacity_orders: number;
          created_at: string;
          cutoff_minutes_before_start: number;
          end_time: string;
          id: string;
          is_blocked: boolean;
          reserved_count: number;
          slot_date: string;
          start_time: string;
          template_id: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "delivery_slots";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      set_slot_capacity: {
        Args: { p_capacity: number; p_slot_id: string };
        Returns: {
          block_reason: string | null;
          booked_count: number;
          capacity_orders: number;
          created_at: string;
          cutoff_minutes_before_start: number;
          end_time: string;
          id: string;
          is_blocked: boolean;
          reserved_count: number;
          slot_date: string;
          start_time: string;
          template_id: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "delivery_slots";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      store_location: {
        Args: Record<PropertyKey, never>;
        Returns: {
          latitude: number;
          longitude: number;
        }[];
      };
      suggest_rider_assignments: {
        Args: { p_slot_id: string };
        Returns: {
          distance_m: number;
          order_id: string;
          sequence_no: number;
          suggested_rider_profile_id: string;
        }[];
      };
      validate_coupon: { Args: { p_code: string; p_subtotal_paise: number }; Returns: Json };
      verify_delivery_pin: { Args: { p_order_id: string; p_pin: string }; Returns: boolean };
      write_off_delivered_stock: {
        Args: {
          p_actor: string;
          p_note: string;
          p_product_id: string;
          p_qty_g: number;
          p_reference_id: string;
          p_reference_type: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: "admin" | "customer" | "delivery";
      cod_settlement_status: "pending" | "settled";
      coupon_discount_type: "percent" | "fixed";
      order_source: "online" | "manual";
      order_status:
        | "pending_payment"
        | "confirmed"
        | "preparing"
        | "ready_for_dispatch"
        | "dispatched"
        | "delivered"
        | "cancelled";
      payment_state: "created" | "authorized" | "captured" | "failed";
      payment_status: "unpaid" | "paid" | "failed" | "refunded" | "partially_refunded";
      refund_status: "pending" | "processed" | "failed";
      reservation_status: "active" | "confirmed" | "released" | "expired";
      rider_assignment_status: "suggested" | "confirmed" | "reassigned" | "cancelled";
      stock_movement_type:
        | "receipt"
        | "reservation"
        | "reservation_release"
        | "sale_online"
        | "sale_offline"
        | "wastage"
        | "adjustment";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "customer", "delivery"],
      cod_settlement_status: ["pending", "settled"],
      coupon_discount_type: ["percent", "fixed"],
      order_source: ["online", "manual"],
      order_status: [
        "pending_payment",
        "confirmed",
        "preparing",
        "ready_for_dispatch",
        "dispatched",
        "delivered",
        "cancelled",
      ],
      payment_state: ["created", "authorized", "captured", "failed"],
      payment_status: ["unpaid", "paid", "failed", "refunded", "partially_refunded"],
      refund_status: ["pending", "processed", "failed"],
      reservation_status: ["active", "confirmed", "released", "expired"],
      rider_assignment_status: ["suggested", "confirmed", "reassigned", "cancelled"],
      stock_movement_type: [
        "receipt",
        "reservation",
        "reservation_release",
        "sale_online",
        "sale_offline",
        "wastage",
        "adjustment",
      ],
    },
  },
} as const;
