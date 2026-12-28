CREATE INDEX "idx_ai_execution_logs_user_date" ON "fund_app"."ai_execution_logs" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "idx_chat_messages_session_created" ON "fund_app"."chat_messages" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_dca_plans_enabled_next_date" ON "fund_app"."dca_plans" USING btree ("enabled","next_execution_date");--> statement-breakpoint
CREATE INDEX "idx_fund_transactions_user_status_date" ON "fund_app"."fund_transactions" USING btree ("user_id","status","order_date");--> statement-breakpoint
CREATE INDEX "idx_fund_transactions_status_order_date" ON "fund_app"."fund_transactions" USING btree ("status","order_date");--> statement-breakpoint
CREATE INDEX "idx_fund_transactions_fund_code_order_date" ON "fund_app"."fund_transactions" USING btree ("fund_code","order_date");--> statement-breakpoint
CREATE INDEX "idx_sector_capital_dict_date" ON "fund_app"."sector_capital_daily" USING btree ("dict_value","date");--> statement-breakpoint
CREATE INDEX "idx_strategy_signals_lookup" ON "fund_app"."strategy_signals" USING btree ("fund_code","strategy_name","latest_date");